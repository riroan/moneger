'use client';

import { useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatCurrency } from '@moneger/shared';
import { dateOnly, daysUntilMaturity, formatRemaining } from '@/lib/utils/loan';
import type { Loan } from './types';
import { LOAN_LIMITS } from '@/lib/constants';
import { CardTitle, DisclosureRow, EmptyState, ListAddButton, LoadError, PageSkeleton, QuietButton, SummaryHero } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import ConfirmModal from '@/components/settings/ConfirmModal';

const LoanFormModal = lazyClient(() => import('./LoanFormModal'));
const LoanExtendModal = lazyClient(() => import('./LoanExtendModal'));

// 이 일수 이하로 남으면 만기 임박(coral)으로 표시한다.
const DUE_SOON_DAYS = 30;

/** 이름 아래 한 마디. 급한 것만 색 */
function maturityStatus(days: number): { text: string; tone: string } {
  if (days < 0) return { text: `만기 ${-days}일 경과`, tone: 'font-medium text-accent-coral' };
  if (days === 0) return { text: '오늘 만기', tone: 'font-medium text-accent-coral' };
  return { text: formatRemaining(days), tone: days <= DUE_SOON_DAYS ? 'font-medium text-accent-coral' : '' };
}

export default function LoansTab() {
  usePreload([LoanFormModal, LoanExtendModal]);
  const { data, isLoading, error: loadError, refetch: fetchData } = useApi<{ loans: Loan[]; totalBalance: number }>('/api/loans');
  const loans = data?.loans ?? [];
  const totalBalance = data?.totalBalance ?? 0;
  const [formLoan, setFormLoan] = useState<Loan | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [extendLoan, setExtendLoan] = useState<Loan | null>(null);
  const [deleteLoan, setDeleteLoan] = useState<Loan | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const mutate = useMutate();

  const openForm = (loan: Loan | null) => {
    setFormLoan(loan);
    setIsFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteLoan) return;
    setIsDeleting(true);
    const deleted = await mutate(`/api/loans/${deleteLoan.id}`, 'DELETE', undefined, '대출을 삭제하지 못했습니다');
    setIsDeleting(false);
    if (!deleted) return;
    setDeleteLoan(null);
    fetchData();
  };

  if (isLoading) return <PageSkeleton heroRows={1} rows={3} />;
  if (!data) return <LoadError message={loadError ?? ''} onRetry={fetchData} />;

  const nearest = loans[0] ?? null; // 서버가 만기 임박순으로 내려준다

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <SummaryHero
        label="총 대출 잔액"
        value={formatCurrency(totalBalance)}
        sub={loans.length > 0 ? `대출 ${loans.length}건 · 순자산 계산에서 차감됩니다` : '등록된 대출이 없습니다'}
        stats={
          nearest
            ? [
                {
                  label: '가까운 만기',
                  value: maturityStatus(daysUntilMaturity(nearest.maturityDate)).text,
                  sub: <span className="whitespace-nowrap">{nearest.name.length <= 6 ? nearest.name : dateOnly(nearest.maturityDate)}</span>,
                },
              ]
            : []
        }
      />

      <section className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px]">
        <CardTitle
          count={`${loans.length}/${LOAN_LIMITS.MAX_COUNT}`}
          action={<ListAddButton label="대출 추가" isFull={loans.length >= LOAN_LIMITS.MAX_COUNT} onClick={() => openForm(null)} />}
        >
          대출 목록
        </CardTitle>

        {loans.length === 0 ? (
          <EmptyState action={{ label: '대출 등록', onClick: () => openForm(null) }}>
            전세대출 같은 대출을 등록하면 만기까지 남은 날을 보여주고 순자산에서 뺍니다
          </EmptyState>
        ) : (
          <ul className="flat-list">
            {loans.map((loan) => {
              const due = maturityStatus(daysUntilMaturity(loan.maturityDate));
              return (
                <DisclosureRow
                  key={loan.id}
                  title={loan.name}
                  value={formatCurrency(loan.balance)}
                  meta={
                    <>
                      <span className={`whitespace-nowrap ${due.tone}`}>{due.text}</span>
                      <span className="whitespace-nowrap"> · 연 {loan.interestRate}%</span>
                      {loan.extensionCount > 0 && <span className="whitespace-nowrap"> · 연장 {loan.extensionCount}회</span>}
                    </>
                  }
                  expanded={expandedId === loan.id}
                  onToggle={() => setExpandedId(expandedId === loan.id ? null : loan.id)}
                >
                  <div className="flex flex-wrap gap-2">
                    <QuietButton onClick={() => setExtendLoan(loan)}>만기 연장</QuietButton>
                    <QuietButton aria-label={`${loan.name} 수정`} onClick={() => openForm(loan)}>수정</QuietButton>
                    <QuietButton danger className="ml-auto" aria-label={`${loan.name} 삭제`} onClick={() => setDeleteLoan(loan)}>
                      삭제
                    </QuietButton>
                  </div>
                  <p className="mt-3 text-xs text-text-muted tabular-nums sm:text-sm">
                    <span className="whitespace-nowrap">{dateOnly(loan.startDate)} 시작</span>
                    <span className="whitespace-nowrap"> · {dateOnly(loan.maturityDate)} 만기</span>
                  </p>
                  {loan.note && <p className="mt-1 text-xs text-text-muted [overflow-wrap:anywhere] sm:text-sm">{loan.note}</p>}
                  {loan.extensions.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-1 text-xs font-medium text-text-secondary">연장 이력</p>
                      <ul className="flex flex-col gap-1">
                        {loan.extensions.slice(0, 3).map((ext) => (
                          <li key={ext.id} className="text-xs text-text-muted tabular-nums">
                            {dateOnly(ext.createdAt)} 연장 · 만기 {dateOnly(ext.previousMaturityDate)} → {dateOnly(ext.newMaturityDate)}
                            {ext.previousRate !== ext.newRate && ` · 금리 ${ext.previousRate}% → ${ext.newRate}%`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </DisclosureRow>
              );
            })}
          </ul>
        )}
      </section>

      {isFormOpen && (
        <LoanFormModal
          loan={formLoan}
          onClose={() => setIsFormOpen(false)}
          onSaved={() => {
            setIsFormOpen(false);
            fetchData();
          }}
        />
      )}

      <ConfirmModal
        isOpen={!!deleteLoan}
        title={`'${deleteLoan?.name ?? ''}' 대출을 삭제할까요?`}
        message="연장 이력도 함께 삭제되고, 순자산 계산에서 빠집니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteLoan(null)}
      />

      {extendLoan && (
        <LoanExtendModal
          loan={extendLoan}
          onClose={() => setExtendLoan(null)}
          onSaved={() => {
            setExtendLoan(null);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

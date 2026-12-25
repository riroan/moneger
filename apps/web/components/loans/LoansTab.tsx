'use client';

import { useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatCurrency } from '@moneger/shared';
import { dateText, daysUntilMaturity, formatRemaining } from '@/lib/utils/loan';
import { formatDateOnly } from '@/utils/formatters';
import type { Loan } from './types';
import { LOAN_LIMITS } from '@/lib/constants';
import { CARD, CardTitle, DisclosureRow, DotList, EmptyState, ListAddButton, LoadError, PageColumns, PageSkeleton, QuietButton, RowActions, SummaryHero } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { DOT } from '@/lib/utils/dot';

const LoanFormModal = lazyClient(() => import('./LoanFormModal'));
const LoanExtendModal = lazyClient(() => import('./LoanExtendModal'));
const LoanBalanceSheet = lazyClient(() => import('./LoanBalanceSheet'));

// 이 일수 이하로 남으면 만기 임박(coral)으로 표시한다.
const DUE_SOON_DAYS = 30;

/** 이름 아래 한 마디. 급한 것만 색 */
function maturityStatus({ balance, maturityDate }: Loan): { text: string; tone: string } {
  if (balance === 0) return { text: '다 갚음', tone: '' };
  const days = daysUntilMaturity(maturityDate);
  if (days < 0) return { text: `만기 ${-days}일 지남`, tone: 'font-medium text-accent-coral' };
  if (days === 0) return { text: '오늘 만기', tone: 'font-medium text-accent-coral' };
  return { text: formatRemaining(days), tone: days <= DUE_SOON_DAYS ? 'font-medium text-accent-coral' : '' };
}

export default function LoansTab() {
  usePreload([LoanFormModal, LoanExtendModal, LoanBalanceSheet]);
  const { data, isLoading, error: loadError, refetch: fetchData } = useApi<{ loans: Loan[]; totalBalance: number }>('/api/loans');
  const loans = data?.loans ?? [];
  const totalBalance = data?.totalBalance ?? 0;
  const [formLoan, setFormLoan] = useState<Loan | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [extendLoan, setExtendLoan] = useState<Loan | null>(null);
  const [balanceLoan, setBalanceLoan] = useState<Loan | null>(null);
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
    const deleted = await mutate(`/api/loans/${deleteLoan.id}`, 'DELETE', undefined, '대출을 삭제하지 못했습니다', '대출을 삭제했습니다');
    setIsDeleting(false);
    if (!deleted) return;
    setDeleteLoan(null);
    fetchData();
  };

  if (isLoading) return <PageSkeleton />;
  if (!data) return <LoadError message={loadError ?? ''} onRetry={fetchData} />;

  // 다음 달 이후에 시작하는 대출은 자산 화면의 부채에도 아직 없다
  const hasLater = loans.reduce((sum, loan) => sum + loan.balance, 0) !== totalBalance;
  const nearest = loans.find((loan) => loan.balance > 0) ?? null; // 서버가 만기 임박순으로 내려준다

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={loans.length > 0 && (
          <SummaryHero
            label="총 대출 잔액"
            value={formatCurrency(totalBalance)}
            sub={`대출 ${loans.length}건${DOT}${hasLater ? '다음 달부터 시작하는 것은 뺐습니다' : '순자산 계산에서 차감됩니다'}`}
            stats={
              nearest
                ? [
                    {
                      label: '가까운 만기',
                      value: maturityStatus(nearest).text,
                      sub: <span className="whitespace-nowrap">{nearest.name.length <= 6 ? nearest.name : dateText(nearest.maturityDate)}</span>,
                    },
                  ]
                : []
            }
          />
        )}
      >
        <section className={CARD}>
          {loans.length > 0 && <CardTitle
            count={`${loans.length}/${LOAN_LIMITS.MAX_COUNT}`}
            action={<ListAddButton label="대출 추가" isFull={loans.length >= LOAN_LIMITS.MAX_COUNT} onClick={() => openForm(null)} />}
          >
            대출 목록
          </CardTitle>}

          {loans.length === 0 ? (
            <EmptyState title="대출을 등록해보세요" action={{ label: '대출 등록', onClick: () => openForm(null) }}>
              만기까지 남은 날을 보여주고 순자산에서 뺍니다
            </EmptyState>
          ) : (
            <ul className="flat-list">
              {loans.map((loan) => {
                const due = maturityStatus(loan);
                return (
                  <DisclosureRow
                    key={loan.id}
                    title={loan.name}
                    value={formatCurrency(loan.balance)}
                    meta={
                      <DotList
                        items={[
                          daysUntilMaturity(loan.startDate) > 0 && `${dateText(loan.startDate)} 시작`,
                          <span key="due" className={due.tone}>{due.text}</span>,
                          `연 ${loan.interestRate}%`,
                          loan.extensionCount > 0 && `연장 ${loan.extensionCount}회`,
                        ]}
                      />
                    }
                    expanded={expandedId === loan.id}
                    onToggle={() => setExpandedId(expandedId === loan.id ? null : loan.id)}
                  >
                    <RowActions name={loan.name} onEdit={() => openForm(loan)} onDelete={() => setDeleteLoan(loan)}>
                      <QuietButton onClick={() => setBalanceLoan(loan)}>잔액 갱신</QuietButton>
                      <QuietButton onClick={() => setExtendLoan(loan)}>만기 연장</QuietButton>
                    </RowActions>
                    <p className="mt-3 text-xs text-text-muted tabular-nums lg:text-sm">
                      <span className="whitespace-nowrap">{dateText(loan.startDate)} 시작</span>
                      {DOT}<span className="whitespace-nowrap">{dateText(loan.maturityDate)} 만기</span>
                    </p>
                    {loan.note && <p className="mt-1 text-xs text-text-muted [overflow-wrap:anywhere] lg:text-sm">{loan.note}</p>}
                    {loan.extensions.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-1 text-xs font-medium text-text-secondary">연장 이력</p>
                        <ul className="flex flex-col gap-1">
                          {loan.extensions.slice(0, 3).map((ext) => (
                            <li key={ext.id} className="text-xs text-text-muted tabular-nums">
                              {formatDateOnly(ext.createdAt)} 연장{DOT}만기 {dateText(ext.previousMaturityDate)} → {dateText(ext.newMaturityDate)}
                              {ext.previousRate !== ext.newRate && `${DOT}금리 ${ext.previousRate}% → ${ext.newRate}%`}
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
      </PageColumns>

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

      {balanceLoan && (
        <LoanBalanceSheet
          loan={balanceLoan}
          onClose={() => setBalanceLoan(null)}
          onSaved={() => {
            setBalanceLoan(null);
            fetchData();
          }}
        />
      )}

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

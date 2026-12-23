'use client';

import { useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { FaPlus } from 'react-icons/fa';
import { MdDelete, MdEdit, MdOutlineAccountBalance } from 'react-icons/md';
import { formatCurrency } from '@moneger/shared';
import { dateOnly, daysUntilMaturity, formatRemaining } from '@/lib/utils/loan';
import type { Loan } from './types';
import { EmptyState, LoadError, PageSkeleton, SummaryHero } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import ConfirmModal from '@/components/settings/ConfirmModal';

const LoanFormModal = lazyClient(() => import('./LoanFormModal'));
const LoanExtendModal = lazyClient(() => import('./LoanExtendModal'));

// 이 일수 이하로 남으면 만기 임박(coral)으로 표시한다.
const DUE_SOON_DAYS = 30;

function maturityBadge(days: number): { text: string; className: string } {
  if (days < 0) return { text: `만기 ${-days}일 경과`, className: 'bg-accent-coral/15 text-accent-coral' };
  if (days === 0) return { text: '오늘 만기', className: 'bg-accent-coral/15 text-accent-coral' };
  return {
    text: formatRemaining(days),
    className: days <= DUE_SOON_DAYS ? 'bg-accent-coral/15 text-accent-coral' : 'bg-accent-blue/15 text-accent-blue',
  };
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
  const mutate = useMutate();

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
                  value: maturityBadge(daysUntilMaturity(nearest.maturityDate)).text,
                  sub: <span className="whitespace-nowrap">{nearest.name.length <= 6 ? nearest.name : dateOnly(nearest.maturityDate)}</span>,
                },
              ]
            : []
        }
      />

      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
            <MdOutlineAccountBalance className="text-lg sm:text-xl text-accent-purple" /> 대출
            <span className="text-xs sm:text-sm text-text-muted font-normal">({loans.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => {
              setFormLoan(null);
              setIsFormOpen(true);
            }}
            aria-label="대출 추가"
            className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
          >
            <FaPlus className="text-xs" /> 추가
          </button>
        </div>

        {loans.length === 0 ? (
          <EmptyState
            action={{
              label: '대출 등록',
              onClick: () => {
                setFormLoan(null);
                setIsFormOpen(true);
              },
            }}
          >
            전세대출 같은 대출을 등록하면 만기까지 남은 날을 보여주고 순자산에서 뺍니다
          </EmptyState>
        ) : (
          <div className="flat-list flex flex-col gap-3">
            {loans.map((loan) => {
              const badge = maturityBadge(daysUntilMaturity(loan.maturityDate));
              return (
                <div key={loan.id} className="flat-row rounded-[14px] bg-bg-secondary p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm sm:text-base font-medium [overflow-wrap:anywhere]">{loan.name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-lg whitespace-nowrap ${badge.className}`}>
                          {badge.text}
                        </span>
                        {loan.extensionCount > 0 && (
                          <span className="text-xs px-1.5 py-0.5 rounded-lg whitespace-nowrap bg-bg-card text-text-muted">
                            연장 {loan.extensionCount}회
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-sm sm:text-base font-medium tabular-nums shrink-0">
                      {formatCurrency(loan.balance)}
                    </span>
                  </div>
                  {/* 금액 옆이 아니라 카드 전체 폭에 둔다 — 좁은 화면에서 기간이 화살표마다 세 줄로 갈라졌다 */}
                  <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-text-muted tabular-nums">
                    <span className="whitespace-nowrap">연 {loan.interestRate}%</span>
                    <span className="whitespace-nowrap">
                      {dateOnly(loan.startDate)} → {dateOnly(loan.maturityDate)}
                    </span>
                  </p>
                  {loan.note && <p className="text-xs text-text-muted mt-0.5">{loan.note}</p>}

                  {loan.extensions.length > 0 && (
                    <ul className="mt-3 pt-3 border-t border-[var(--border)] flex flex-col gap-1">
                      {loan.extensions.slice(0, 3).map((ext) => (
                        <li key={ext.id} className="text-xs text-text-muted tabular-nums">
                          {dateOnly(ext.createdAt)} 연장 · 만기 {dateOnly(ext.previousMaturityDate)} →{' '}
                          {dateOnly(ext.newMaturityDate)}
                          {ext.previousRate !== ext.newRate && ` · 금리 ${ext.previousRate}% → ${ext.newRate}%`}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExtendLoan(loan)}
                      className="text-sm text-text-muted hover:text-text-secondary bg-bg-card hover:bg-bg-card-hover rounded-lg transition-colors min-h-11 px-3.5 cursor-pointer"
                    >
                      만기 연장
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormLoan(loan);
                        setIsFormOpen(true);
                      }}
                      title="수정"
                      aria-label={`${loan.name} 수정`}
                      className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:bg-bg-card-hover hover:text-text-secondary transition-colors cursor-pointer"
                    >
                      <MdEdit className="text-lg" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteLoan(loan)}
                      title="삭제"
                      aria-label={`${loan.name} 삭제`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:bg-bg-card-hover hover:text-accent-coral transition-colors cursor-pointer"
                    >
                      <MdDelete className="text-lg" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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

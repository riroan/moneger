'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { FaPlus } from 'react-icons/fa';
import { MdOutlineAccountBalance } from 'react-icons/md';
import { formatCurrency } from '@moneger/shared';
import { dateOnly, daysUntilMaturity, formatRemaining } from '@/lib/utils/loan';
import type { Loan } from './types';

const LoanFormModal = dynamic(() => import('./LoanFormModal'), { ssr: false });
const LoanExtendModal = dynamic(() => import('./LoanExtendModal'), { ssr: false });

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
  const [loans, setLoans] = useState<Loan[]>([]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [formLoan, setFormLoan] = useState<Loan | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [extendLoan, setExtendLoan] = useState<Loan | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/loans');
      const json = await res.json();
      if (json.success) {
        setLoans(json.data.loans);
        setTotalBalance(json.data.totalBalance);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (id: string) => {
    setError('');
    try {
      const res = await fetch(`/api/loans/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json();
        setError(json.error || '삭제하지 못했습니다');
        return;
      }
      setConfirmDeleteId(null);
      fetchData();
    } catch {
      setError('삭제하지 못했습니다');
    }
  };

  if (isLoading) return null;

  const nearest = loans[0] ?? null; // 서버가 만기 임박순으로 내려준다

  return (
    <div className="animate-[fadeIn_0.5s_ease-out]">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">총 대출 잔액</p>
          <p className="text-xl sm:text-3xl font-bold text-text-primary tabular-nums">
            {formatCurrency(totalBalance)}
          </p>
          <p className="text-xs text-text-muted mt-1">대출 {loans.length}건 · 순자산 계산에서 차감됩니다</p>
        </div>

        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">가장 가까운 만기</p>
          {nearest ? (
            <>
              <p className="text-xl sm:text-3xl font-bold text-text-primary tabular-nums">
                {maturityBadge(daysUntilMaturity(nearest.maturityDate)).text}
              </p>
              <p className="text-xs text-text-muted tabular-nums mt-1">
                {nearest.name} · {dateOnly(nearest.maturityDate)}
              </p>
            </>
          ) : (
            <p className="text-sm text-text-muted">등록된 대출이 없습니다</p>
          )}
        </div>
      </div>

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

        {error && <p className="text-xs text-accent-coral mb-3">{error}</p>}

        {loans.length === 0 ? (
          <p className="text-sm text-text-muted py-8 text-center">
            전세대출 같은 대출을 등록하면 만기와 연장 이력을 여기서 관리합니다.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {loans.map((loan) => {
              const badge = maturityBadge(daysUntilMaturity(loan.maturityDate));
              return (
                <div key={loan.id} className="rounded-[14px] bg-bg-secondary p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm sm:text-base font-medium break-words line-clamp-2">{loan.name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full whitespace-nowrap ${badge.className}`}>
                          {badge.text}
                        </span>
                        {loan.extensionCount > 0 && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full whitespace-nowrap bg-bg-card text-text-muted">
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
                      연장
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormLoan(loan);
                        setIsFormOpen(true);
                      }}
                      className="text-sm text-text-muted hover:text-text-secondary bg-bg-card hover:bg-bg-card-hover rounded-lg transition-colors min-h-11 px-3.5 cursor-pointer"
                    >
                      수정
                    </button>
                    {confirmDeleteId === loan.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(loan.id)}
                          className="text-sm text-accent-coral bg-accent-coral/15 rounded-lg transition-colors min-h-11 px-3.5 cursor-pointer"
                        >
                          정말 삭제
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-text-muted hover:text-text-secondary transition-colors py-1.5 px-1.5 cursor-pointer"
                        >
                          취소
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(loan.id)}
                        className="min-h-11 text-sm text-text-muted hover:text-accent-coral transition-colors px-3 cursor-pointer"
                      >
                        삭제
                      </button>
                    )}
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

'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { MdAdd } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { daysUntilReady, findDropHint } from '@/lib/utils/wishlist';
import type { WishlistItem } from './types';

const WishlistFormModal = dynamic(() => import('./WishlistFormModal'), { ssr: false });
const WishlistItemSheet = dynamic(() => import('./WishlistItemSheet'), { ssr: false });

interface Baseline {
  balance: number;
  remainingTotal: number;
  disposableAmount: number;
  hasDailyBalance: boolean;
}

interface Stats {
  skippedTotal: number;
  boughtTotal: number;
  buyRate: number | null;
}

export default function WishlistTab() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // 체크 상태는 서버에 저장하지 않는다 — "지금 이 순간의 가정"이라 다시 열면 초기화된다.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [sheetItem, setSheetItem] = useState<WishlistItem | null>(null);
  const [formItem, setFormItem] = useState<WishlistItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/wishlist');
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setBaseline(json.data.baseline);
        setStats(json.data.stats);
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

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // 계산은 전부 여기서. 체크/해제에 서버 왕복이 없고 원장에도 아무 영향이 없다.
  const selectedItems = items.filter((item) => selectedIds.has(item.id));
  const selectedTotal = selectedItems.reduce((sum, item) => sum + item.amount, 0);
  const disposable = baseline?.disposableAmount ?? 0;
  const projected = disposable - selectedTotal;
  const dropHint = findDropHint(selectedItems, disposable);

  if (isLoading) return null;

  return (
    // min-h-[100dvh]로 항상 뷰포트보다 길게 만든다 — sticky는 컨테이너가 뷰포트보다
    // 짧으면 붙지 않아서, 항목이 몇 개 없을 때 바가 화면 중간에 떠버린다.
    <div className="animate-[fadeIn_0.5s_ease-out] flex flex-col min-h-[100dvh]">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-lg font-semibold">위시리스트</h1>
        <button
          type="button"
          onClick={() => {
            setFormItem(null);
            setIsFormOpen(true);
          }}
          aria-label="위시리스트에 담기"
          className="w-8 h-8 rounded-lg bg-bg-secondary border border-[var(--border)] text-text-secondary hover:bg-bg-card-hover transition-colors cursor-pointer flex items-center justify-center"
        >
          <MdAdd className="text-base" />
        </button>
      </div>

      {stats && stats.buyRate !== null && (
        <p className="text-xs text-text-muted tabular-nums mb-4">
          담아뒀다 안 산 금액 {formatCurrency(stats.skippedTotal)} · 금액 기준 구매율{' '}
          {Math.round(stats.buyRate * 100)}%
        </p>
      )}

      {/* flex-1이 남은 높이를 먹어 바를 뷰포트 하단으로 밀어낸다 */}
      <div className="flex-1">
      {items.length === 0 ? (
        <p className="text-sm text-text-muted py-8 text-center">
          사고 싶은 것을 담아두면 여기서 잔액을 미리 계산해봅니다.
        </p>
      ) : (
        <div className="flex flex-col gap-4 mb-4">
          {items.map((item) => {
            const isSelected = selectedIds.has(item.id);
            const remainingDays = daysUntilReady(item.readyAt);
            return (
              <div
                key={item.id}
                className={`bg-bg-card border rounded-[16px] sm:rounded-[20px] p-4 transition-colors ${
                  isSelected ? 'border-accent-blue/35' : 'border-[var(--border)]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelected(item.id)}
                    aria-label={`${item.name} 선택`}
                    className="w-5 h-5 rounded accent-accent-blue cursor-pointer shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => setSheetItem(item)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{item.name}</span>
                      <span className="block text-xs text-text-muted mt-0.5">
                        {remainingDays > 0 ? `D-${remainingDays}` : '지금 살 수 있음'}
                      </span>
                    </span>
                    <span className="text-sm font-medium tabular-nums shrink-0">
                      {formatCurrency(item.amount)}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* 하단 스티키 바 — 목록이 길어져도 계산 결과가 화면에 남는다 */}
      <div className="sticky bottom-0 -mx-4 bg-bg-card border-t border-[var(--border)] p-4">
        {baseline?.hasDailyBalance ? (
          <>
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-sm text-text-muted">고정비 제외 가용액</span>
              <span className="text-sm text-text-secondary tabular-nums">
                {formatCurrency(disposable)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-text-muted">선택 {selectedItems.length}건 합계</span>
              <span className="text-sm text-accent-coral tabular-nums">
                {formatSignedCurrency(-selectedTotal)}
              </span>
            </div>
            <div className="h-px bg-[var(--border)] my-3" />
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-text-secondary">구매 후 예상 잔액</span>
              <span
                className={`text-xl font-semibold tabular-nums ${
                  projected >= 0 ? 'text-accent-mint' : 'text-accent-coral'
                }`}
              >
                {formatSignedCurrency(projected)}
              </span>
            </div>
            {dropHint && (
              <p className="text-xs text-text-muted tabular-nums mt-2">
                {dropHint.name} 하나만 빼면 {formatSignedCurrency(projected + dropHint.amount)}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-text-muted">거래를 먼저 기록하면 가용액을 계산합니다</p>
        )}
      </div>

      {sheetItem && (
        <WishlistItemSheet
          item={sheetItem}
          onClose={() => setSheetItem(null)}
          onEdit={(item) => {
            setSheetItem(null);
            setFormItem(item);
            setIsFormOpen(true);
          }}
          onDone={() => {
            setSheetItem(null);
            fetchData();
          }}
        />
      )}

      {isFormOpen && (
        <WishlistFormModal
          item={formItem}
          onClose={() => setIsFormOpen(false)}
          onSaved={() => {
            setIsFormOpen(false);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

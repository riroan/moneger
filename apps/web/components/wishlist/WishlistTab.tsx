'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { FaPlus } from 'react-icons/fa';
import { MdOutlineShoppingBag } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { WISHLIST_LIMITS } from '@/lib/constants';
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
    <div className="animate-[fadeIn_0.5s_ease-out]">
      {/* 상단 요약 카드 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        {/* 구매 후 예상 잔액 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">구매 후 예상 잔액</p>
          {baseline?.hasDailyBalance ? (
            <>
              <p
                className={`text-xl sm:text-3xl font-bold tabular-nums ${
                  projected >= 0 ? 'text-accent-mint' : 'text-accent-coral'
                }`}
              >
                {formatSignedCurrency(projected)}
              </p>
              <p className="text-xs text-text-muted tabular-nums mt-1">
                고정비 제외 가용액 {formatCurrency(disposable)}에서{' '}
                {formatSignedCurrency(-selectedTotal)}
              </p>
            </>
          ) : (
            <p className="text-sm text-text-muted">거래를 먼저 기록하면 가용액을 계산합니다</p>
          )}
        </div>

        {/* 선택 합계 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 sm:p-5">
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">
            선택 {selectedItems.length}건 합계
          </p>
          {/* 0건은 지출이 아니라 "아직 안 골랐다"는 중립 상태라 coral을 쓰지 않는다 */}
          <p
            className={`text-xl sm:text-3xl font-bold tabular-nums ${
              selectedTotal > 0 ? 'text-accent-coral' : 'text-text-muted'
            }`}
          >
            {formatSignedCurrency(-selectedTotal)}
          </p>
          {/* 힌트는 가용액이 있을 때만 — 없으면 disposable 0이라 "빼면 ₩0"이라는 가짜 힌트가 된다 */}
          <p className="text-xs text-text-muted tabular-nums mt-1">
            {baseline?.hasDailyBalance && dropHint
              ? `${dropHint.name} 하나만 빼면 ${formatSignedCurrency(projected + dropHint.amount)}`
              : '체크한 항목이 여기 더해집니다'}
          </p>
        </div>

        {/* 담아뒀다 안 산 금액 */}
        {stats && stats.buyRate !== null && (
          <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 sm:p-5">
            <p className="text-xs sm:text-sm text-text-secondary mb-1.5">담아뒀다 안 산 금액</p>
            <p className="text-xl sm:text-3xl font-bold text-accent-mint tabular-nums">
              {formatCurrency(stats.skippedTotal)}
            </p>
            <p className="text-xs text-text-muted tabular-nums mt-1">
              금액 기준 구매율 {Math.round(stats.buyRate * 100)}%
            </p>
          </div>
        )}
      </div>

      {/* 목록 */}
      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
            <MdOutlineShoppingBag className="text-lg sm:text-xl text-accent-purple" /> 위시리스트
            <span className="text-xs sm:text-sm text-text-muted font-normal">
              ({items.length}/{WISHLIST_LIMITS.MAX_COUNT})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => {
              setFormItem(null);
              setIsFormOpen(true);
            }}
            aria-label="위시리스트에 담기"
            className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
          >
            <FaPlus className="text-xs" /> 담기
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-text-muted py-8 text-center">
            사고 싶은 것을 담아두면 여기서 잔액을 미리 계산해봅니다.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {items.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const remainingDays = daysUntilReady(item.readyAt);
              return (
                <div
                  key={item.id}
                  className={`rounded-[14px] transition-colors p-4 ${
                    isSelected
                      ? 'bg-accent-blue/10'
                      : 'bg-bg-secondary hover:bg-bg-card-hover'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* 체크박스(20px)는 label로 감싸 누르는 영역을 44px로 넓힌다 — 보이는 크기는 그대로 */}
                    <label className="-m-3 flex shrink-0 cursor-pointer items-center justify-center p-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelected(item.id)}
                        aria-label={`${item.name} 선택`}
                        className="w-5 h-5 rounded accent-accent-blue cursor-pointer shrink-0"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSheetItem(item)}
                      className="flex-1 min-w-0 min-h-11 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <span className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="text-sm sm:text-base font-medium break-words line-clamp-2 min-w-0">
                          {item.name}
                        </span>
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded-full whitespace-nowrap ${
                            remainingDays > 0
                              ? 'bg-accent-blue/15 text-accent-blue'
                              : 'bg-accent-mint/15 text-accent-mint'
                          }`}
                        >
                          {remainingDays > 0 ? `${remainingDays}일 더 고민` : '지금 살 수 있음'}
                        </span>
                      </span>
                      <span className="text-sm sm:text-base font-medium tabular-nums shrink-0">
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

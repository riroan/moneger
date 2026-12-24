'use client';

import { useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatCurrency } from '@moneger/shared';
import { WISHLIST_LIMITS } from '@/lib/constants';
import { daysUntilReady, findDropHint } from '@/lib/utils/wishlist';
import type { WishlistItem } from './types';
import { CARD, CardTitle, EmptyState, ListAddButton, LoadError, PageColumns, PageSkeleton, SummaryHero, RowText } from '@/components/common';
import { useApi } from '@/lib/client/api';

const WishlistFormModal = lazyClient(() => import('./WishlistFormModal'));
const WishlistItemSheet = lazyClient(() => import('./WishlistItemSheet'));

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
  usePreload([WishlistFormModal, WishlistItemSheet]);
  const { data, isLoading, error, refetch: fetchData } = useApi<{ items: WishlistItem[]; baseline: Baseline; stats: Stats }>('/api/wishlist');
  const items = data?.items ?? [];
  const baseline = data?.baseline ?? null;
  const stats = data?.stats ?? null;

  // 체크 상태는 서버에 저장하지 않는다 — "지금 이 순간의 가정"이라 다시 열면 초기화된다.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [sheetItem, setSheetItem] = useState<WishlistItem | null>(null);
  const [formItem, setFormItem] = useState<WishlistItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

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

  if (isLoading) return <PageSkeleton rows={3} />;
  if (!data) return <LoadError message={error ?? ''} onRetry={fetchData} />;

  // 다 사거나 뺀 뒤에도 '안 산 금액'은 남는다 — 한 번도 담은 적 없을 때만 빈 화면
  const isEmpty = items.length === 0 && (stats === null || stats.buyRate === null);

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={!isEmpty && (
          <SummaryHero
            label={selectedItems.length > 0 ? '구매 후 예상 잔액' : '고정비 빼고 남은 돈'}
            value={baseline?.hasDailyBalance ? formatCurrency(projected) : '-'}
            valueTone={!baseline?.hasDailyBalance ? 'text-text-muted' : projected >= 0 ? 'text-text-primary' : 'text-accent-coral'}
            sub={
              !baseline?.hasDailyBalance
                ? '내역을 먼저 적으면 가용액을 계산합니다'
                : dropHint
                  ? `${dropHint.name} 하나만 빼면 ${formatCurrency(projected + dropHint.amount)}`
                  : selectedItems.length === 0
                    ? '살 것을 고르면 남을 돈을 보여줍니다'
                    : `고른 ${selectedItems.length}건 ${formatCurrency(selectedTotal)}을 뺐습니다`
            }
            // 고를 때마다 줄이 생기고 없어지면 누르던 목록이 밀린다 — 계산은 위 한 줄로만
            stats={[
              ...(stats && stats.buyRate !== null
                ? [{ label: '담아뒀다 안 산 금액', value: formatCurrency(stats.skippedTotal) }]
                : []),
            ]}
          />
        )}
      >
        <section className={CARD}>
          {!isEmpty && <CardTitle
            count={`${items.length}/${WISHLIST_LIMITS.MAX_COUNT}`}
            action={
              <ListAddButton
                label="위시리스트에 담기"
                isFull={items.length >= WISHLIST_LIMITS.MAX_COUNT}
                onClick={() => {
                  setFormItem(null);
                  setIsFormOpen(true);
                }}
              >
                담기
              </ListAddButton>
            }
          >
            담아 둔 것
          </CardTitle>}

          {items.length === 0 ? (
            <EmptyState
              title={isEmpty ? '사고 싶은 것을 담아보세요' : undefined}
              action={{
                label: '담기',
                onClick: () => {
                  setFormItem(null);
                  setIsFormOpen(true);
                },
              }}
            >
              샀을 때 얼마가 남는지 미리 계산합니다
            </EmptyState>
          ) : (
            <ul className="flat-list">
              {items.map((item) => {
                const isSelected = selectedIds.has(item.id);
                const remainingDays = daysUntilReady(item.readyAt);
                // 고민은 끝났어도 가진 돈보다 비싸면 '살 수 있음'이 아니다
                const shortage = baseline?.hasDailyBalance ? item.amount - disposable : 0;
                const canBuy = remainingDays <= 0 && shortage <= 0;
                return (
                  <li key={item.id} className="flat-row flex items-center gap-3">
                    {/* 체크박스(20px)는 label로 감싸 누르는 영역을 44px로 넓힌다 — 보이는 크기는 그대로 */}
                    <label className="-m-3 flex shrink-0 cursor-pointer items-center justify-center p-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelected(item.id)}
                        aria-label={`${item.name} 선택`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSheetItem(item)}
                      className="min-h-11 min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <RowText
                        title={item.name}
                        value={formatCurrency(item.amount)}
                        meta={
                          remainingDays > 0
                            ? `${remainingDays}일 더 고민`
                            : canBuy
                              ? '지금 살 수 있음'
                              : `${formatCurrency(shortage)} 부족`
                        }
                        metaTone={canBuy ? 'text-accent-mint' : undefined}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </PageColumns>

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

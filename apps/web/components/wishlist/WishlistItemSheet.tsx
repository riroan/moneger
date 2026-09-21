'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { useEscapeKey } from '@/hooks';
import type { WishlistItem } from './types';

interface WishlistItemSheetProps {
  item: WishlistItem;
  onClose: () => void;
  onEdit: (item: WishlistItem) => void;
  /** 항목이 닫히거나 삭제된 뒤 (목록 재조회) */
  onDone: () => void;
}

export default function WishlistItemSheet({ item, onClose, onEdit, onDone }: WishlistItemSheetProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(true, onClose);

  const send = async (url: string, init: RequestInit) => {
    setIsBusy(true);
    setError('');
    try {
      const res = await fetch(url, init);
      if (res.ok) {
        onDone();
        return;
      }
      const json = await res.json();
      setError(json.error || '처리하지 못했습니다');
    } catch {
      setError('처리하지 못했습니다');
    } finally {
      setIsBusy(false);
    }
  };

  const resolve = (as: 'BOUGHT' | 'SKIPPED') =>
    send(`/api/wishlist/${item.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ as }),
    });

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div
        className="w-full sm:max-w-[420px] bg-bg-card border border-[var(--border)] rounded-t-[24px] sm:rounded-[24px] animate-[fadeInUp_0.3s_ease-out] p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <span className="text-base font-medium truncate">{item.name}</span>
          <span className="text-sm text-text-secondary tabular-nums shrink-0">
            {formatCurrency(item.amount)}
          </span>
        </div>

        {item.note && <p className="text-xs text-text-muted mb-4">{item.note}</p>}

        {/* 위시리스트는 원장에 쓰지 않는다 — 이 문구가 빠지면 지출을 두 번 적거나 아예 안 적는다. */}
        <p className="text-xs text-text-muted mb-3">
          목록만 정리합니다. 실제 지출은 거래로 따로 기록해야 잔액에 반영됩니다.
        </p>

        {error && <p className="text-xs text-accent-coral mb-3">{error}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => resolve('BOUGHT')}
            disabled={isBusy}
            className="bg-bg-secondary text-text-primary rounded-lg text-sm font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            샀어요
          </button>
          <button
            type="button"
            onClick={() => resolve('SKIPPED')}
            disabled={isBusy}
            className="bg-bg-secondary text-text-primary rounded-lg text-sm font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            안 사기
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            disabled={isBusy}
            className="bg-bg-secondary text-text-secondary rounded-lg text-sm hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => send(`/api/wishlist/${item.id}`, { method: 'DELETE' })}
            disabled={isBusy}
            className="bg-bg-secondary text-accent-coral rounded-lg text-sm hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            삭제
          </button>
        </div>
      </div>
    </div>
  );
}

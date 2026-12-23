'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { useBottomSheet, useEscapeKey } from '@/hooks';
import type { WishlistItem } from './types';
import { errorText } from '@/lib/client/error-text';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useToast } from '@/contexts/ToastContext';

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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { showToast } = useToast();

  useEscapeKey(true, onClose);
  const sheetRef = useBottomSheet(onClose, { trapActive: !confirmDelete });

  const send = async (url: string, init: RequestInit, done: string) => {
    setIsBusy(true);
    setError('');
    try {
      const res = await fetch(url, init);
      if (res.ok) {
        showToast(done, 'success');
        onDone();
        return;
      }
      const json = await res.json();
      setError(errorText(json.error, '처리하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '처리하지 못했습니다'));
    } finally {
      setIsBusy(false);
    }
  };

  const resolve = (as: 'BOUGHT' | 'SKIPPED') =>
    send(`/api/wishlist/${item.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ as }),
    }, as === 'BOUGHT' ? '구매 완료로 정리했습니다' : '사지 않기로 정리했습니다');

  const remove = async () => {
    await send(`/api/wishlist/${item.id}`, { method: 'DELETE' }, '위시리스트에서 삭제했습니다');
    setConfirmDelete(false);
  };

  return (
    <>
    <div
      className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="relative outline-none w-full sm:max-w-[420px] bg-bg-card border border-b-0 border-[var(--border)] rounded-t-[24px] sm:border-b sm:rounded-[24px] animate-[fadeInUp_0.3s_ease-out] px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-text-muted/40 sm:hidden" aria-hidden="true" />

        {/* 상세 화면이라 이름을 자르지 않고 줄바꿈한다(목록에서 잘린 이름을 여기서 확인). 오른쪽은 닫기 버튼 자리 */}
        <div className="mb-4 pr-10">
          <h2 className="text-base font-medium break-keep [overflow-wrap:anywhere]">{item.name}</h2>
          <p className="mt-1 text-sm text-text-secondary tabular-nums">{formatCurrency(item.amount)}</p>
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
            구매 완료
          </button>
          <button
            type="button"
            onClick={() => resolve('SKIPPED')}
            disabled={isBusy}
            className="bg-bg-secondary text-text-primary rounded-lg text-sm font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            구매 안 함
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
            onClick={() => setConfirmDelete(true)}
            disabled={isBusy}
            className="bg-bg-secondary text-accent-coral rounded-lg text-sm hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3"
          >
            삭제
          </button>
        </div>

        {/* KRDS: 바텀시트에 닫기 버튼 필수, 마크업은 마지막(본문을 먼저 읽게) — 위치만 우상단 */}
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-2 top-4 inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary transition-colors hover:text-text-primary cursor-pointer sm:top-5"
        >
          ×
        </button>
      </div>
    </div>
    <ConfirmModal
      isOpen={confirmDelete}
      title={`'${item.name}' 항목을 삭제할까요?`}
      message="삭제하면 되돌릴 수 없습니다."
      confirmText="삭제"
      isLoading={isBusy}
      onConfirm={remove}
      onCancel={() => setConfirmDelete(false)}
    />
    </>
  );
}

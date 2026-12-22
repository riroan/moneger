'use client';

import { useState } from 'react';
import { CurrencyInput } from '@/components/common';
import { useEscapeKey, useBottomSheet } from '@/hooks';
import { WISHLIST_LIMITS } from '@/lib/constants';
import type { WishlistItem } from './types';
import { errorText } from '@/lib/client/error-text';

interface WishlistFormModalProps {
  /** null이면 새로 담기, 있으면 수정 */
  item: WishlistItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function WishlistFormModal({ item, onClose, onSaved }: WishlistFormModalProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? String(item.amount) : '');
  const [note, setNote] = useState(item?.note ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(true, onClose);

  const handleSave = async () => {
    const parsedAmount = parseInt(amount || '0', 10);
    if (!name.trim()) {
      setError('이름을 입력해주세요');
      return;
    }
    if (parsedAmount <= 0) {
      setError('금액을 입력해주세요');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(item ? `/api/wishlist/${item.id}` : '/api/wishlist', {
        method: item ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), amount: parsedAmount, note: note.trim() || null }),
      });
      if (res.ok) {
        onSaved();
        return;
      }
      const json = await res.json();
      setError(errorText(json.error, '저장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '저장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  const sheetRef = useBottomSheet(onClose);

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item ? '위시리스트 항목 수정' : '위시리스트에 담기'}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-text-primary">
            {item ? '항목 수정' : '위시리스트에 담기'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="mb-5">
          <label htmlFor="wishlist-form-modal-1" className="block text-sm font-medium text-text-secondary mb-2">이름</label>
          <input id="wishlist-form-modal-1"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={WISHLIST_LIMITS.NAME_MAX}
            placeholder="예: 소니 WH-1000XM6 헤드폰"
            className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3.5 px-4"
            autoFocus
          />
        </div>

        <div className="mb-5">
          <label htmlFor="wishlist-form-modal-2" className="block text-sm font-medium text-text-secondary mb-2">예상 금액</label>
          <CurrencyInput id="wishlist-form-modal-2" value={amount} onChange={setAmount} />
        </div>

        <div className="mb-6">
          <label htmlFor="wishlist-form-modal-3" className="block text-sm font-medium text-text-secondary mb-2">메모 (선택)</label>
          <input id="wishlist-form-modal-3"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={WISHLIST_LIMITS.NOTE_MAX}
            placeholder="왜 사고 싶은지"
            className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3.5 px-4"
          />
        </div>

        <div className="sheet-footer">
          {error && <p role="alert" className="basis-full text-sm text-accent-coral">{error}</p>}
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 p-3.5"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            {isSaving ? '저장 중...' : item ? '저장' : '담기'}
          </button>
        </div>
      </div>
    </div>
  );
}

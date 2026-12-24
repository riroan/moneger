'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet } from '@/components/common';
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
  const [nameError, setNameError] = useState('');
  const [amountError, setAmountError] = useState('');

  const handleSave = async () => {
    const parsedAmount = parseInt(amount || '0', 10);
    const hasName = !!name.trim();
    if (!hasName) setNameError('이름을 입력해주세요');
    if (parsedAmount <= 0) setAmountError('금액을 입력해주세요');
    if (!hasName || parsedAmount <= 0) return;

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

  return (
    <Sheet
      title={item ? '항목 수정' : '위시리스트에 담기'}
      onClose={onClose}
      error={error}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className={SECONDARY_BTN}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={PRIMARY_BTN}
          >
            {isSaving ? '저장 중…' : item ? '저장' : '담기'}
          </button>
        </>
      }
    >
      <div className="mb-5">
        <label htmlFor="wishlist-form-modal-1" className={LABEL}>이름</label>
        <input id="wishlist-form-modal-1"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameError('');
          }}
          maxLength={WISHLIST_LIMITS.NAME_MAX}
          placeholder="예: 무선 헤드폰"
          className={nameError ? INPUT_ERROR : INPUT}
          autoFocus={!item}
        />
        {nameError && <FieldError>{nameError}</FieldError>}
      </div>

      <div className="mb-5">
        <label htmlFor="wishlist-form-modal-2" className={LABEL}>예상 금액</label>
        <CurrencyInput id="wishlist-form-modal-2" value={amount} onChange={(value) => { setAmount(value); setAmountError(''); }} hasError={!!amountError} />
        {amountError && <FieldError>{amountError}</FieldError>}
      </div>

      <div>
        <label htmlFor="wishlist-form-modal-3" className={LABEL}>메모 <span className="font-normal text-text-muted">(선택)</span></label>
        <input id="wishlist-form-modal-3"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={WISHLIST_LIMITS.NOTE_MAX}
          placeholder="왜 사고 싶은지"
          className={INPUT}
        />
      </div>
    </Sheet>
  );
}

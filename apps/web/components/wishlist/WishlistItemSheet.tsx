'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { PRIMARY_BTN, QuietButton, SECONDARY_BTN, Sheet } from '@/components/common';
import type { WishlistItem } from './types';
import { errorText } from '@/lib/client/error-text';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useToast, type ToastAction } from '@/contexts/ToastContext';
import { useModalStore } from '@/stores';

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
  /** '구매 완료'를 누른 뒤 지출로도 적을지 묻는 중. 여기서 닫으면 아무것도 바뀌지 않는다 */
  const [isBought, setIsBought] = useState(false);
  const { showToast } = useToast();
  const openTransactionModalWith = useModalStore((state) => state.openTransactionModalWith);

  const send = async (url: string, init: RequestInit, done: string, action?: ToastAction): Promise<boolean> => {
    setIsBusy(true);
    setError('');
    try {
      const res = await fetch(url, init);
      if (res.ok) {
        showToast(done, 'success', { action });
        onDone();
        return true;
      }
      const json = await res.json();
      setError(errorText(json.error, '처리하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '처리하지 못했습니다'));
    } finally {
      setIsBusy(false);
    }
    return false;
  };

  // 두 단추가 나란히 있어 잘못 누르기 쉽다
  const undo = {
    label: '되돌리기',
    onClick: async () => {
      try {
        const res = await fetch(`/api/wishlist/${item.id}/resolve`, { method: 'DELETE', signal: withTimeLimit(SAVE_LIMIT_MS) });
        if (!res.ok) throw new Error((await res.json()).error);
        onDone();
        showToast('위시리스트에 다시 담았습니다', 'success');
      } catch (error) {
        showToast(errorText(error, '되돌리지 못했습니다'), 'error');
      }
    },
  };

  const resolve = (as: 'BOUGHT' | 'SKIPPED', action?: ToastAction) =>
    send(`/api/wishlist/${item.id}/resolve`, {
      method: 'POST',
      signal: withTimeLimit(SAVE_LIMIT_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ as }),
    }, as === 'BOUGHT' ? '구매 완료로 정리했습니다' : '사지 않기로 정리했습니다', action);

  // 산 값과 이름을 이미 안다 — 내역에 처음부터 다시 치게 하지 않는다
  const buyAndRecord = async () => {
    if (await resolve('BOUGHT')) openTransactionModalWith({ description: item.name, amount: item.amount });
  };

  const remove = async () => {
    await send(`/api/wishlist/${item.id}`, { method: 'DELETE', signal: withTimeLimit(SAVE_LIMIT_MS) }, '위시리스트에서 삭제했습니다');
    setConfirmDelete(false);
  };

  return (
    <Sheet
      title={item.name}
      onClose={onClose}
      trapActive={!confirmDelete}
      error={error}
      footer={
        isBought ? (
          <>
            <button type="button" onClick={() => resolve('BOUGHT', undo)} disabled={isBusy} className={SECONDARY_BTN}>
              기록 안 함
            </button>
            <button type="button" onClick={buyAndRecord} disabled={isBusy} className={PRIMARY_BTN}>
              지출로 기록
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => resolve('SKIPPED', undo)} disabled={isBusy} className={SECONDARY_BTN}>
              구매 안 함
            </button>
            <button type="button" onClick={() => setIsBought(true)} disabled={isBusy} className={PRIMARY_BTN}>
              구매 완료
            </button>
          </>
        )
      }
      after={
        <ConfirmModal
          isOpen={confirmDelete}
          title={`'${item.name}' 항목을 삭제할까요?`}
          message="삭제하면 되돌릴 수 없습니다."
          confirmText="삭제"
          isLoading={isBusy}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      }
    >
      <p className="text-2xl font-bold tabular-nums text-text-primary">{formatCurrency(item.amount)}</p>
      {item.note && <p className="mt-2 text-sm text-text-secondary [overflow-wrap:anywhere]">{item.note}</p>}
      {/* 위시리스트는 원장에 쓰지 않는다 — 묻지 않으면 지출을 두 번 적거나 아예 안 적는다 */}
      {isBought ? (
        <p role="status" className="mt-4 text-sm text-text-secondary [word-break:keep-all]">
          구매 완료로 정리합니다. 지출로도 기록할까요? 기록해야 잔액에서 빠집니다.
        </p>
      ) : (
        <div className="mt-4 flex gap-2">
          <QuietButton onClick={() => onEdit(item)} disabled={isBusy}>수정</QuietButton>
          <QuietButton danger onClick={() => setConfirmDelete(true)} disabled={isBusy} className="ml-auto">삭제</QuietButton>
        </div>
      )}
    </Sheet>
  );
}

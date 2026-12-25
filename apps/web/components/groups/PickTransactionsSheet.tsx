'use client';

import { memo, useCallback, useState } from 'react';
import { MdCheck } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { DotList, EmptyState, ListSkeleton, LoadError, MonthStepper, PRIMARY_BTN, RowText, SECONDARY_BTN, Sheet } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import { useSave } from '@/hooks/useSave';
import { useToast } from '@/contexts/ToastContext';
import { send, unwrap } from '@/lib/client/post-once';
import { errorText } from '@/lib/client/error-text';
import { formatListDate } from '@/utils/formatters';
import type { TransactionWithCategory } from '@/types';

interface PickTransactionsSheetProps {
  group: { id: string; name: string };
  onClose: () => void;
  onSaved: () => void;
}

const signedAmount = (tx: TransactionWithCategory) => (tx.type === 'EXPENSE' ? -tx.amount : tx.amount);

interface PickRowProps {
  tx: TransactionWithCategory;
  isPicked: boolean;
  onToggle: (tx: TransactionWithCategory) => void;
}

/** 한 달이 수백 줄일 수 있어, 체크하면 그 줄만 다시 그린다 */
const PickRow = memo(function PickRow({ tx, isPicked, onToggle }: PickRowProps) {
  const category = tx.category?.name || '미분류';
  const name = tx.description || category;
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3 py-3">
        <input type="checkbox" checked={isPicked} onChange={() => onToggle(tx)} className="peer sr-only" />
        <span
          aria-hidden
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-base peer-focus-visible:ring-2 peer-focus-visible:ring-accent-blue/70 ${
            isPicked ? 'border-accent-blue bg-accent-blue text-bg-card' : 'border-text-muted text-transparent'
          }`}
        >
          <MdCheck />
        </span>
        <RowText
          title={name}
          value={formatSignedCurrency(signedAmount(tx))}
          valueTone={tx.type === 'EXPENSE' ? '' : 'text-accent-mint'}
          meta={<DotList items={[category !== name && category, formatListDate(tx.date)]} />}
        />
      </label>
    </li>
  );
});

/** 다녀온 뒤에 묶는 여행처럼, 이미 적은 내역을 골라 한 번에 그룹에 넣는다. 달을 옮겨도 고른 것은 남는다 */
export default function PickTransactionsSheet({ group, onClose, onSaved }: PickTransactionsSheetProps) {
  const [month, setMonth] = useState(currentMonthKey);
  const [picked, setPicked] = useState<Map<string, number>>(new Map());
  const { showToast } = useToast();
  const { isSaving, error: saveError, save: runSave } = useSave(onClose);
  const [year, monthNumber] = month.split('-').map(Number);
  const { data, isStale, error, refetch } = useApi<TransactionWithCategory[]>(
    `/api/transactions?year=${year}&month=${monthNumber}&ungrouped=true&limit=1000`,
    { keepPrevious: true }
  );

  const toggle = useCallback(
    (tx: TransactionWithCategory) =>
      setPicked((prev) => {
        const next = new Map(prev);
        if (!next.delete(tx.id)) next.set(tx.id, signedAmount(tx));
        return next;
      }),
    []
  );
  const total = [...picked.values()].reduce((sum, amount) => sum + amount, 0);

  const save = () =>
    runSave(async () => {
      const transactionIds = [...picked.keys()];
      const change = (method: 'POST' | 'DELETE') => send(`/api/groups/${group.id}/transactions`, method, { transactionIds }).then(unwrap);
      await change('POST');
      // 잘못 넣으면 하나씩 열어 빼야 했다
      showToast(`내역 ${picked.size}건을 그룹에 넣었습니다`, 'success', {
        action: {
          label: '되돌리기',
          onClick: () =>
            void change('DELETE')
              .then(() => showToast('그룹에서 도로 뺐습니다', 'success'))
              .catch((e) => showToast(errorText(e, '되돌리지 못했습니다'), 'error'))
              .then(onSaved),
        },
      });
      onSaved();
    }, '그룹에 넣지 못했습니다');

  return (
    <Sheet
      title="적은 내역 넣기"
      sub={<span className="[overflow-wrap:anywhere]">&apos;{group.name}&apos;에 넣을 내역을 골라주세요</span>}
      onClose={onClose}
      error={saveError}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving || picked.size === 0} className={PRIMARY_BTN}>
            {isSaving ? '넣는 중…' : picked.size > 0 ? `${picked.size}건 넣기` : '넣기'}
          </button>
        </>
      }
    >
      <div className="flex">
        <MonthStepper month={month} onChange={setMonth} />
      </div>
      <p className="mt-3 text-sm text-text-muted" aria-live="polite">
        {picked.size > 0 ? `${picked.size}건 골랐습니다${total !== 0 ? `, ${formatCurrency(Math.abs(total))}` : ''}` : '다른 그룹에 없는 내역만 나옵니다'}
      </p>

      {!data ? (
        error ? <LoadError inCard message={error} onRetry={refetch} /> : <ListSkeleton rows={5} />
      ) : data.length === 0 ? (
        <EmptyState>이 달에는 넣을 내역이 없습니다</EmptyState>
      ) : (
        <ul className={`mt-1 divide-y divide-[var(--border)] ${isStale ? 'opacity-50' : ''}`} aria-busy={isStale}>
          {data.map((tx) => (
            <PickRow key={tx.id} tx={tx} isPicked={picked.has(tx.id)} onToggle={toggle} />
          ))}
        </ul>
      )}
    </Sheet>
  );
}

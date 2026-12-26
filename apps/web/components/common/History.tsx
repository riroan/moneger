import type { ReactNode } from 'react';
import { formatListDay } from '@/utils/formatters';

interface HistoryProps {
  title: string;
  /** 있으면 제목 옆 'N건' */
  count?: number;
  /** 줄이 없을 때의 한 줄 */
  empty?: string;
  children?: ReactNode;
}

/** 펼친 줄 안의 기록(지출 내역·저축 내역·최근 기록). 고정비·저축·계좌가 같은 모양 */
export function History({ title, count = 0, empty, children }: HistoryProps) {
  return (
    <div className="mt-4">
      <p className="mb-1 text-xs font-medium text-text-secondary lg:text-sm">
        {title}
        {count > 0 && <>{'\u00a0'}<span className="ml-0.5 font-normal text-text-muted">{count.toLocaleString()}건</span></>}
      </p>
      {empty ? <p className="text-xs text-text-muted lg:text-sm">{empty}</p> : <ul>{children}</ul>}
    </div>
  );
}

interface HistoryRowProps {
  date: string;
  /** 날짜 옆 글자(12회차·이체 상대) */
  children?: ReactNode;
  amount: ReactNode;
  /** 금액 아래 작은 글자 */
  amountSub?: ReactNode;
  amountTone?: string;
  onClick?: () => void;
  /** 줄 끝의 버튼(이체 삭제). 버튼 있는 줄과 섞인 목록에서는 null을 주면 금액 끝이 맞는다 */
  action?: ReactNode;
}

/** 날짜 · 이름 · 금액 한 줄. 누르거나 지울 수 있는 줄만 44px */
export function HistoryRow({ date, children, amount, amountSub, amountTone = 'text-text-secondary', onClick, action }: HistoryRowProps) {
  const body = (
    <>
      <span className="min-w-10 shrink-0 text-xs text-text-muted">{formatListDay(date)}</span>
      <span className="min-w-0 flex-1 text-text-muted [overflow-wrap:anywhere]">{children}</span>
      <span className={`shrink-0 whitespace-nowrap text-right ${amountTone}`}>
        {amount}
        {amountSub && <span className="block text-xs text-text-muted">{amountSub}</span>}
      </span>
      {action === null ? <span aria-hidden className="w-5 shrink-0" /> : action}
    </>
  );
  const row = `flex w-full items-center gap-2 text-left text-sm tabular-nums ${onClick || action ? 'min-h-11' : 'min-h-9'} ${amountSub ? 'py-1.5' : ''}`;
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className={`${row} cursor-pointer transition-colors hover:text-text-primary`}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

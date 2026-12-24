import type { ReactNode } from 'react';
import { MdKeyboardArrowDown } from 'react-icons/md';
import { needsOwnLine } from '@/lib/utils/line-fit';

interface DisclosureRowProps {
  title: ReactNode;
  /** 오른쪽 끝의 값(금액) */
  value?: ReactNode;
  /** 이름 아래 작은 글씨 한 줄 */
  meta?: ReactNode;
  leading?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  /** 쉬고 있는 항목 — 흐리게 */
  isMuted?: boolean;
  /** 펼치지 않아도 늘 보이는 것(진행 막대) */
  always?: ReactNode;
  children?: ReactNode;
}

/**
 * 누르면 펼쳐지는 목록 한 줄(고정비·대출·저축·계좌·그룹). 줄에는 이름과 금액만 두고, 수정·삭제 같은 할 일은 펼친 안에 둔다 —
 * 줄마다 연필·휴지통이 되풀이되면 정작 이름과 금액이 묻힌다.
 */
export default function DisclosureRow({ title, value, meta, leading, expanded, onToggle, isMuted, always, children }: DisclosureRowProps) {
  // 좁은 화면에서 긴 이름은 한 줄을 다 쓰고, 값은 아래 줄 오른쪽으로
  const isStacked = meta !== undefined && value !== undefined && typeof title === 'string' && needsOwnLine(title, typeof value === 'string' ? value : '₩1,000,000');
  return (
    <li className="flat-row">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={`flex min-h-11 w-full cursor-pointer items-center gap-3 text-left ${isMuted ? 'opacity-60' : ''}`}
      >
        {leading}
        <span className={`min-w-0 flex-1 ${isStacked ? 'max-[359px]:flex max-[359px]:items-baseline max-[359px]:gap-x-3 max-[359px]:flex-wrap' : ''}`}>
          <span className={`flex items-baseline justify-between gap-3 ${isStacked ? 'max-[359px]:contents' : ''}`}>
            <span className={`min-w-0 text-sm font-medium text-text-primary [overflow-wrap:anywhere] sm:text-base ${isStacked ? 'max-[359px]:w-full' : ''}`}>{title}</span>
            {value !== undefined && (
              <span className={`shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-text-primary sm:text-base ${isStacked ? 'max-[359px]:order-last max-[359px]:ml-auto' : ''}`}>{value}</span>
            )}
          </span>
          {meta && <span className={`mt-0.5 block text-xs text-text-muted [overflow-wrap:anywhere] sm:text-sm ${isStacked ? 'max-[359px]:min-w-0 max-[359px]:flex-1' : ''}`}>{meta}</span>}
        </span>
        <MdKeyboardArrowDown aria-hidden className={`-mr-1 shrink-0 text-xl text-text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {always}
      {expanded && <div className="pt-3 animate-[fadeIn_0.2s_ease-out]">{children}</div>}
    </li>
  );
}

import type { ReactNode } from 'react';
import { MdKeyboardArrowDown } from 'react-icons/md';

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
  return (
    <li className="flat-row">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={`flex min-h-11 w-full cursor-pointer items-center gap-3 text-left ${isMuted ? 'opacity-60' : ''}`}
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-sm font-medium text-text-primary [overflow-wrap:anywhere] sm:text-base">{title}</span>
            {value !== undefined && (
              <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-text-primary sm:text-base">{value}</span>
            )}
          </span>
          {meta && <span className="mt-0.5 block text-xs text-text-muted [overflow-wrap:anywhere] sm:text-sm">{meta}</span>}
        </span>
        <MdKeyboardArrowDown aria-hidden className={`-mr-1 shrink-0 text-xl text-text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {always}
      {expanded && <div className="pt-3 animate-[fadeIn_0.2s_ease-out]">{children}</div>}
    </li>
  );
}

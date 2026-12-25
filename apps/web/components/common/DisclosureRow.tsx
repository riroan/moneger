import type { ReactNode } from 'react';
import { MdKeyboardArrowDown } from 'react-icons/md';
import RowText from './RowText';

interface DisclosureRowProps {
  title: ReactNode;
  /** 오른쪽 끝의 값(금액) */
  value?: ReactNode;
  /** 이름 아래 작은 글씨 한 줄 */
  meta?: ReactNode;
  leading?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  /** 쉬고 있는 항목 — 아이콘만 흐리게, 글자는 옅은 색으로(줄째 흐리면 작은 글씨를 읽을 수 없다) */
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
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left"
      >
        {isMuted ? <span className="shrink-0 opacity-50">{leading}</span> : leading}
        <RowText title={title} value={value} meta={meta} isMuted={isMuted} hasIcon={!!leading} hasArrow />
        <MdKeyboardArrowDown aria-hidden className={`-mr-1 shrink-0 text-xl text-text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {always}
      {expanded && <div className="pt-3 animate-[fadeIn_0.2s_ease-out]">{children}</div>}
    </li>
  );
}

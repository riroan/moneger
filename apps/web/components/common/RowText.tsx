import type { ReactNode } from 'react';
import { needsOwnLine } from '@/lib/utils/line-fit';

interface RowTextProps {
  title: ReactNode;
  /** 오른쪽 끝의 값(금액) */
  value?: ReactNode;
  /** 이름 아래 작은 글씨 한 줄 */
  meta?: ReactNode;
  /** 색은 뜻이 있을 때만 */
  metaTone?: string;
  valueTone?: string;
  /** 쉬고 있는 항목 — 이름과 금액을 설명과 같은 옅은 색으로 */
  isMuted?: boolean;
  /** 줄에 함께 있는 것 — 글자 자리가 그만큼 좁다 */
  hasIcon?: boolean;
  hasArrow?: boolean;
}

/**
 * 목록 한 줄의 글자: 이름 왼쪽, 금액 오른쪽, 그 아래 설명. 좁은 자리에서 긴 이름은 한 줄을 다 쓰고 금액은 아래 줄 오른쪽으로.
 * 화면이 아니라 이 줄의 폭으로 가른다 — 데스크톱 홈의 옆 칸도 휴대폰만큼 좁다. 18.2em은 320px 화면의 아이콘 없는 줄까지 든다
 */
export default function RowText({ title, value, meta, metaTone = 'text-text-muted', valueTone = 'text-text-primary', isMuted = false, hasIcon = true, hasArrow = false }: RowTextProps) {
  const isStacked =
    meta !== undefined &&
    value !== undefined &&
    typeof title === 'string' &&
    needsOwnLine(title, typeof value === 'string' ? value : '₩1,000,000', { hasIcon, hasArrow, meta: typeof meta === 'string' ? meta : undefined });
  return (
    <span className="@container block min-w-0 flex-1 text-sm lg:text-base">
      <span className={`block ${isStacked ? '@max-[18.2em]:flex @max-[18.2em]:items-baseline @max-[18.2em]:gap-x-3 @max-[18.2em]:flex-wrap' : ''}`}>
        <span className={`flex items-baseline justify-between gap-3 ${isStacked ? '@max-[18.2em]:contents' : ''}`}>
          <span className={`min-w-0 font-medium [overflow-wrap:anywhere] ${isMuted ? 'text-text-muted' : 'text-text-primary'} ${isStacked ? '@max-[18.2em]:w-full' : ''}`}>{title}</span>
          {value !== undefined && (
            <span className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${isMuted ? 'text-text-muted' : valueTone} ${isStacked ? '@max-[18.2em]:order-last @max-[18.2em]:ml-auto' : ''}`}>{value}</span>
          )}
        </span>
        {meta && <span className={`mt-0.5 block text-xs [overflow-wrap:anywhere] lg:text-sm ${metaTone} ${isStacked ? '@max-[18.2em]:min-w-0 @max-[18.2em]:flex-auto' : ''}`}>{meta}</span>}
      </span>
    </span>
  );
}

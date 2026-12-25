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
  /** 왼쪽 아이콘 칸과 오른쪽 화살표가 모두 있는 줄 — 글자 자리가 그만큼 좁다 */
  hasArrow?: boolean;
  /** 아이콘도 화살표도 없는 줄 — 글자 자리가 넓다 */
  isPlain?: boolean;
}

/** 목록 한 줄의 글자: 이름 왼쪽, 금액 오른쪽, 그 아래 설명. 좁은 화면에서 긴 이름은 한 줄을 다 쓰고 금액은 아래 줄 오른쪽으로 */
export default function RowText({ title, value, meta, metaTone = 'text-text-muted', valueTone = 'text-text-primary', hasArrow = false, isPlain = false }: RowTextProps) {
  const isStacked =
    meta !== undefined &&
    value !== undefined &&
    typeof title === 'string' &&
    needsOwnLine(title, typeof value === 'string' ? value : '₩1,000,000', { hasArrow, isPlain, meta: typeof meta === 'string' ? meta : undefined });
  return (
    <span className={`block min-w-0 flex-1 ${isStacked ? 'max-[359px]:flex max-[359px]:items-baseline max-[359px]:gap-x-3 max-[359px]:flex-wrap' : ''}`}>
      <span className={`flex items-baseline justify-between gap-3 ${isStacked ? 'max-[359px]:contents' : ''}`}>
        <span className={`min-w-0 text-sm font-medium text-text-primary [overflow-wrap:anywhere] lg:text-base ${isStacked ? 'max-[359px]:w-full' : ''}`}>{title}</span>
        {value !== undefined && (
          <span className={`shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums lg:text-base ${valueTone} ${isStacked ? 'max-[359px]:order-last max-[359px]:ml-auto' : ''}`}>{value}</span>
        )}
      </span>
      {meta && <span className={`mt-0.5 block text-xs [overflow-wrap:anywhere] lg:text-sm ${metaTone} ${isStacked ? 'max-[359px]:min-w-0 max-[359px]:flex-auto' : ''}`}>{meta}</span>}
    </span>
  );
}

import type { ReactNode } from 'react';
import { Meter, StatRows, type HeroStat } from '@/components/common';

/** 홈 요약 카드(고정비·저축·증권)의 몸통: 숫자 → 막대 → 설명 → 줄. 화면 요약(SummaryHero)과 같은 차례이고 숫자만 작다 */
export default function CardStat({ value, unit, sub, subTone = 'text-text-muted', progress, rows }: {
  value: string;
  /** 숫자 뒤 작은 단위('/월', '45%') */
  unit?: ReactNode;
  sub?: ReactNode;
  subTone?: string;
  /** 0–100. 있으면 진행 막대 */
  progress?: number;
  rows: HeroStat[];
}) {
  return (
    <>
      <p className="text-2xl font-bold leading-none tracking-tight tabular-nums text-text-primary">
        <span className="whitespace-nowrap">{value}</span>
        {unit && <>{' '}<span className="text-sm font-normal tracking-normal text-text-muted">{unit}</span></>}
      </p>
      {progress !== undefined && <Meter value={progress} className="mt-3" />}
      {sub && <p className={`mt-2 text-sm tabular-nums [overflow-wrap:anywhere] ${subTone}`}>{sub}</p>}
      {rows.length > 0 && <StatRows items={rows} className="-mb-2.5 mt-3 border-t border-[var(--border)]" />}
    </>
  );
}

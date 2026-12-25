import type { ReactNode } from 'react';
import { shareText } from '@/lib/utils/percent';

export interface Share {
  key: string;
  label: string;
  /** 0–100 */
  ratio: number;
  color: string;
  /** 없으면 비율이 오른쪽 값이 된다(금액이 같은 화면에 이미 있을 때) */
  value?: ReactNode;
  valueClass?: string;
  /** 비율 대신 보일 말(마이너스라 계산에서 뺀 항목) */
  ratioText?: string;
  note?: ReactNode;
}

const percent = (item: Share): string => item.ratioText ?? shareText(item.ratio);

/** 전체를 이루는 몫: 가로 막대 하나 + '색 이름 비율 … 금액' 줄. 자산 구성비·고정비 비중 */
export default function ShareBar({ items }: { items: Share[] }) {
  // 좁은 화면에서는 '비율 +증감'이 어떤 줄만 아래로 꺾여 들쭉날쭉했다. 증감이 있으면 모든 줄을 두 줄로
  const hasNotes = items.some((item) => item.note);
  return (
    <>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-bg-secondary" aria-hidden>
        {items.map((item) => item.ratio > 0 && <div key={item.key} style={{ width: `${item.ratio}%`, backgroundColor: item.color }} />)}
      </div>
      <dl className="mt-2 divide-y divide-[var(--border)]">
        {items.map((item) => (
          <div key={item.key} className="flex items-baseline justify-between gap-3 py-2 text-sm tabular-nums last:pb-0">
            <dt className="flex min-w-0 items-baseline gap-2 text-text-secondary">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="min-w-0">
                <span className="[overflow-wrap:anywhere]">{item.label}</span>{' '}
                <span className={hasNotes ? 'max-[359px]:mt-0.5 max-[359px]:block' : undefined}>
                  {item.value !== undefined && <span className="whitespace-nowrap font-semibold text-text-primary">{percent(item)}</span>}
                  {item.note && <>{' '}<span className="ml-0.5 whitespace-nowrap text-xs text-text-muted">{item.note}</span></>}
                </span>
              </span>
            </dt>
            <dd className={`whitespace-nowrap text-[min(1rem,5.8vw)] font-semibold ${item.valueClass ?? 'text-text-primary'}`}>{item.value ?? percent(item)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

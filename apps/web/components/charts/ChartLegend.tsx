export interface LegendItem {
  label: string;
  color: string;
  /** 그래프에 그린 모양 그대로: 막대·면은 네모, 선은 선 */
  type: 'rect' | 'line' | 'dashed' | 'dotted';
}

/** 그래프 아래 범례. 화면마다 따로 그리지 않는다 */
export default function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-text-muted">
      {items.map(({ label, color, type }) => (
        <li key={label} className="flex min-w-0 items-center gap-1.5">
          {type === 'rect' ? (
            <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
          ) : (
            <span aria-hidden className="w-5 shrink-0 border-t-2" style={{ borderColor: color, borderTopStyle: type === 'line' ? 'solid' : type }} />
          )}
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        </li>
      ))}
    </ul>
  );
}

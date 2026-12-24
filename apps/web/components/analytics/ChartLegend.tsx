export default function ChartLegend({ items }: { items: { label: string; color: string; type: 'rect' | 'line' | 'dashed' | 'area' }[] }) {
  return (
    <div className="flex items-center justify-center flex-wrap gap-x-3 gap-y-1.5 mt-3 text-xs text-text-muted">
      {items.map(({ label, color, type }) => (
        <span key={label} className="flex min-w-0 items-center gap-1">
          {type === 'rect' || type === 'area' ? (
            <span className="inline-block shrink-0 w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
          ) : type === 'dashed' ? (
            <span className="inline-block shrink-0 w-5 border-t-2 border-dashed" style={{ borderColor: color }} />
          ) : (
            <span className="inline-block shrink-0 w-5 h-0.5 rounded-full" style={{ backgroundColor: color }} />
          )}
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        </span>
      ))}
    </div>
  );
}

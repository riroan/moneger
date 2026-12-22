export default function ChartLegend({ items }: { items: { label: string; color: string; type: 'rect' | 'line' | 'area' }[] }) {
  return (
    <div className="flex items-center justify-center flex-wrap gap-4 mt-3 text-xs text-text-muted">
      {items.map(({ label, color, type }) => (
        <span key={label} className="flex items-center gap-1">
          {type === 'rect' || type === 'area' ? (
            <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
          ) : (
            <span className="inline-block w-5 h-0.5 rounded-full" style={{ backgroundColor: color }} />
          )}
          {label}
        </span>
      ))}
    </div>
  );
}

interface QuickAmountsProps {
  amounts: readonly number[];
  onAdd: (amount: number) => void;
}

const label = (amount: number) => (amount >= 10_000 ? `${amount / 10_000}만` : `${amount / 1_000}천`);

/** 금액 칸 아래 더하기 버튼. 누를 때마다 더해진다 — 숫자 키패드 없이 흔한 금액을 채운다. */
export default function QuickAmounts({ amounts, onAdd }: QuickAmountsProps) {
  return (
    <div className="mt-2 grid grid-cols-4 gap-2">
      {amounts.map((amount) => (
        <button
          key={amount}
          data-fill
          type="button"
          // 숫자는 자판으로 치면 된다. Tab은 다음 칸으로 바로 간다
          tabIndex={-1}
          onClick={() => onAdd(amount)}
          aria-label={`+${label(amount)} 원 더하기`}
          className="min-h-11 cursor-pointer rounded-lg border border-[var(--border)] bg-bg-secondary text-sm font-medium tabular-nums text-text-secondary transition-colors hover:bg-bg-card-hover active:bg-bg-card-hover"
        >
          +{label(amount)}
        </button>
      ))}
    </div>
  );
}

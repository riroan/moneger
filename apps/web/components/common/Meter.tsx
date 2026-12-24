interface MeterProps {
  /** 0–100. 넘치면 가득 찬 막대 */
  value: number;
  /** 뜻이 있는 색(토큰 클래스). 기본은 진행을 뜻하는 파랑 */
  tone?: string;
  /** 카테고리처럼 사용자가 고른 색 */
  color?: string;
  /** 목록 줄 아래에 두는 가는 막대 */
  isThin?: boolean;
  className?: string;
}

/** 얼마나 찼는지 보이는 막대. 숫자는 옆 글자가 말하므로 화면 읽기에서는 건너뛴다 */
export default function Meter({ value, tone = 'bg-accent-blue', color, isThin = false, className = '' }: MeterProps) {
  // 조금이라도 있으면 점이라도 보인다
  const width = value > 0 ? Math.min(100, Math.max(1, value)) : 0;
  return (
    <span aria-hidden className={`block w-full overflow-hidden rounded-full bg-bg-secondary ${isThin ? 'h-1.5' : 'h-2'} ${className}`}>
      <span
        className={`block h-full rounded-full transition-[width] duration-300 ${color ? '' : tone}`}
        style={{ width: `${width}%`, backgroundColor: color }}
      />
    </span>
  );
}

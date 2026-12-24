const EOK = 100_000_000;

/**
 * 세로축 눈금. 0을 지나고 위아래를 자료에 맞춰 따로 자른다 —
 * 차트 기본값은 -4천만~7천만 자료에 -7천만~7천만을 잡아 아래 절반이 비었다.
 */
export function axisTicks(min: number, max: number, count = 5): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  if (low === high) return [0];

  const rough = (high - low) / count;
  const unit = 10 ** Math.floor(Math.log10(rough));
  // 1억이 넘으면 0.1억 단위로 적으므로 2.5배 눈금(1.25억)을 쓰지 않는다
  const steps = Math.max(high, -low) > EOK ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = unit * (steps.find((s) => s * unit >= rough) ?? 10);

  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  // `|| 0`은 -0을 없앤다
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step || 0);
}

/**
 * 가로축에 적을 이름. 마지막(지금)부터 거꾸로 같은 간격으로 고른다 —
 * 차트에 맡기면 들어가는 대로 적어 '7월 8월 10월 12월'처럼 간격이 들쭉날쭉하고 글자가 붙었다.
 */
export function evenLabels(data: { label: string }[], max: number): string[] {
  const step = Math.ceil(data.length / max) || 1;
  return data.filter((_, i) => (data.length - 1 - i) % step === 0).map((point) => point.label);
}

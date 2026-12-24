const TOKENS = ['--accent-blue', '--accent-mint', '--accent-purple', '--accent-yellow', '--accent-coral'];

/**
 * 비중 막대에서 항목을 가르는 색. 토큰이라 밝은 화면에서도 진하기가 맞는다.
 * 다섯 개를 넘으면 같은 순서로 돌되 옅게.
 */
export function itemColor(index: number): string {
  const token = `var(${TOKENS[index % TOKENS.length]})`;
  const step = Math.floor(index / TOKENS.length);
  return step === 0 ? token : `color-mix(in srgb, ${token} ${Math.max(25, 100 - step * 30)}%, var(--bg-card))`;
}

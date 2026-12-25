export type LineType = 'line' | 'dashed' | 'dotted';

/** 이만큼 가까우면 2px 선으로는 같은 색으로 보인다(파랑과 남색, 빨강과 진빨강) */
const NEAR = 60;

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function isNear(a: string, b: string): boolean {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  return Math.hypot(...rgb(a).map((value, i) => value - rgb(b)[i])) < NEAR; // 색 이름·변수면 NaN이라 다른 색으로 본다
}

/** 카테고리 색은 사용자가 고른다. 앞 선과 색이 비슷하면 파선, 그것마저 있으면 점선으로 */
export function lineTypes(colors: string[]): LineType[] {
  const types: LineType[] = [];
  colors.forEach((color, i) => {
    const taken = types.filter((_, j) => isNear(colors[j], color));
    types[i] = !taken.includes('line') ? 'line' : !taken.includes('dashed') ? 'dashed' : 'dotted';
  });
  return types;
}

/** 색을 정하지 않은 카테고리에 차례로 준다 */
const FALLBACK = ['#60a5fa', '#f472b6', '#fb923c', '#a78bfa', '#34d399', '#facc15'];

/** 카테고리 선들의 색과 모양. 그래프와 범례가 같은 것을 쓴다 */
export function categoryLines(categories: { color: string | null }[]): { color: string; type: LineType }[] {
  const colors = categories.map((category, i) => category.color ?? FALLBACK[i % FALLBACK.length]);
  const types = lineTypes(colors);
  return colors.map((color, i) => ({ color, type: types[i] }));
}

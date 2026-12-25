/** 글자 폭 어림. 한글 한 자를 1로 보면 숫자·영문·기호는 0.55쯤이다 */
const widthOf = (text: string) => [...text].reduce((sum, ch) => sum + (/[ᄀ-ᇿ㄰-㆏가-힣一-鿿]/.test(ch) ? 1 : 0.55), 0);

/** 320px 큰글씨에서 이름과 금액이 나눠 쓰는 한 줄 폭(둘 사이 간격을 뺀 한글 글자 수). 왼쪽에 아이콘 칸이 있는 줄 기준 */
const LINE = 10.5;
/** 아이콘 칸에 더해 오른쪽에 펼침 화살표까지 있는 줄 */
const LINE_WITH_ARROW = 8.5;

/** 낱말 단위로 줄을 바꿀 때 몇 줄이 되는지. 한 줄보다 긴 낱말은 중간에서 꺾인다 */
function lineCount(text: string, room: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    const width = widthOf(word);
    if (used > 0 && used + 0.55 + width <= room) {
      used += 0.55 + width;
      continue;
    }
    if (used > 0) lines++;
    lines += Math.ceil(width / room) - 1;
    used = width % room || room;
  }
  return lines;
}

/**
 * 좁은 화면에서 이름을 금액 옆에 두면 꺾이지만, 한 줄을 다 쓰면 덜 꺾이는지.
 * 그런 줄은 이름이 한 줄을 다 쓰고 금액은 아래 줄 오른쪽으로 내려간다 — '회사 점심'이 두 줄로 쪼개지지 않게.
 */
export function needsOwnLine(name: string, amount: string, hasArrow = false): boolean {
  const room = hasArrow ? LINE_WITH_ARROW : LINE;
  return lineCount(name, room) < lineCount(name, Math.max(room - widthOf(amount), 3));
}

/**
 * 요약의 큰 금액. 긴 금액은 한 단계 작게 — 잘리는 것보다 작은 편이 낫다. 12자(-₩36,737,622)는 좁은 화면에서만.
 * vw는 글자를 130%까지 키운 320px에서 카드를 넘지 않는 상한이다. 115%까지는 크기가 그대로다.
 */
export function heroSize(text: string): string {
  if (text.length >= 15) return 'text-[min(1.5rem,9vw)]';
  if (text.length >= 13) return 'text-[min(1.875rem,10.8vw)]';
  if (text.length === 12) return 'text-4xl max-[359px]:text-[min(1.875rem,11.5vw)]';
  return text.length === 11 ? 'text-[min(2.25rem,12.9vw)]' : 'text-[min(2.25rem,13.5vw)]';
}

/** 보조 화면(비교·리포트·연간)의 요약 금액. heroSize보다 한 단계 작다 */
export const subHeroSize = (text: string): string => (text.length >= 15 ? 'text-2xl' : 'text-3xl');

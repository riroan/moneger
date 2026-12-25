/** 글자 폭 어림. 한글 한 자를 1로 보면 숫자·영문·기호는 0.55쯤이다 */
const widthOf = (text: string) => [...text].reduce((sum, ch) => sum + (/[ᄀ-ᇿ㄰-㆏가-힣一-鿿]/.test(ch) ? 1 : 0.55), 0);

/** 320px 큰글씨에서 이름과 금액이 나눠 쓰는 한 줄 폭(둘 사이 간격을 뺀 한글 글자 수). 왼쪽에 아이콘 칸이 있는 줄 기준 */
const LINE = 10.5;
/** 아이콘 칸에 더해 오른쪽에 펼침 화살표까지 있는 줄 */
const LINE_WITH_ARROW = 8.5;
/** 글자만 있는 줄 */
const LINE_PLAIN = 14;
/** 이름(14px) 아래 설명(12px)의 글자 크기 */
const META_SCALE = 12 / 14;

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

interface RowShape {
  /** 아이콘 칸과 펼침 화살표가 모두 있는 줄 */
  hasArrow?: boolean;
  /** 아이콘 칸도 화살표도 없는 줄 */
  isPlain?: boolean;
  /** 이름 아래 설명. 금액이 내려가면 이 줄을 나눠 쓴다. 글자만 있는 줄에서만 따진다 */
  meta?: string;
}

/**
 * 좁은 화면에서 이름을 금액 옆에 두면 꺾이지만, 한 줄을 다 쓰면 덜 꺾이는지.
 * 그런 줄은 이름이 한 줄을 다 쓰고 금액은 아래 줄 오른쪽으로 내려간다 — '회사 점심'이 두 줄로 쪼개지지 않게.
 * 글자만 있는 줄은 자리가 넓어, 설명 옆에 금액이 못 들어가면 셋째 줄로 내리지 않고 이름을 꺾는다.
 * 아이콘이 있는 줄까지 그러면 '아이패드 프로 13인치…'가 세 줄에서 다섯 줄이 된다.
 */
export function needsOwnLine(name: string, amount: string, { hasArrow = false, isPlain = false, meta = '' }: RowShape = {}): boolean {
  const room = isPlain ? LINE_PLAIN : hasArrow ? LINE_WITH_ARROW : LINE;
  const amountWidth = widthOf(amount);
  if (isPlain && widthOf(meta) * META_SCALE + amountWidth > room) return false;
  return lineCount(name, room) < lineCount(name, Math.max(room - amountWidth, 3));
}

/** 굵은 숫자의 실제 글자 폭(em). 숫자·₩·+는 같은 폭이고 쉼표·점·빼기만 좁다 */
const NARROW: Record<string, number> = { ',': 0.31, '.': 0.31, '-': 0.35, ' ': 0.26 };
const emOf = (text: string) => [...text].reduce((sum, ch) => sum + (NARROW[ch] ?? (/[가-힣%]/.test(ch) ? 0.95 : 0.57)), 0);

/**
 * 요약의 큰 금액. 긴 금액은 한 단계 작게, 그래도 넘치면 카드 안쪽 폭에 꼭 맞게 — 잘리는 것보다 작은 편이 낫다.
 * cqi는 부모(`@container`)의 폭이라 화면 폭이나 글자 배율이 무엇이든 카드를 넘지 않는다.
 * isSub는 보조 화면(비교·리포트·연간)의 금액으로 한 단계 작다.
 */
export function heroSize(text: string, isSub = false): { fontSize: string } {
  const rem = text.length >= 15 ? 1.5 : isSub || text.length >= 13 ? 1.875 : 2.25;
  return { fontSize: `min(${rem}rem, ${Math.floor(1000 / emOf(text)) / 10}cqi)` };
}

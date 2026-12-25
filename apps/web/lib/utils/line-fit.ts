/** 굵은 글자의 실제 폭(em, 화면에서 잰 값). 숫자·₩·+는 같은 폭이고 쉼표·점·빼기·괄호·빈칸은 좁다 */
const NARROW: Record<string, number> = { ',': 0.31, '.': 0.31, '·': 0.31, '-': 0.37, '(': 0.37, ')': 0.37, ' ': 0.28 };
const emOf = (text: string) => [...text].reduce((sum, ch) => sum + (NARROW[ch] ?? (/[ᄀ-ᇿ㄰-㆏가-힣一-鿿%MWmw]/.test(ch) ? 0.95 : 0.58)), 0);

/** 320px 화면에서 카드 안쪽 폭, 이름과 금액 사이 간격, 왼쪽 아이콘 칸, 오른쪽 펼침 화살표(px). 이름은 14px이다 */
const ROW = { card: 254, gap: 12, icon: 52, arrow: 28, font: 14 };
/** 이름(14px) 아래 설명(12px)의 글자 크기 */
const META_SCALE = 12 / 14;

/** 낱말 단위로 줄을 바꿀 때 몇 줄이 되는지. 한 줄보다 긴 낱말은 중간에서 꺾인다 */
function lineCount(text: string, room: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(' ')) {
    const width = emOf(word);
    if (used > 0 && used + emOf(' ') + width <= room) {
      used += emOf(' ') + width;
      continue;
    }
    if (used > 0) lines++;
    lines += Math.ceil(width / room) - 1;
    used = width % room || room;
  }
  return lines;
}

interface RowShape {
  /** 왼쪽 아이콘 칸 */
  hasIcon?: boolean;
  /** 오른쪽 펼침 화살표 */
  hasArrow?: boolean;
  /** 이름 아래 설명. 금액이 내려가면 이 줄을 나눠 쓴다. 아이콘이 없는 줄에서만 따진다 */
  meta?: string;
}

/**
 * 좁은 화면에서 이름을 금액 옆에 두면 꺾이지만, 한 줄을 다 쓰면 덜 꺾이는지.
 * 그런 줄은 이름이 한 줄을 다 쓰고 금액은 아래 줄 오른쪽으로 내려간다 — 긴 이름이 금액 옆의 좁은 자리에서 여러 줄로 쪼개지지 않게.
 * 아이콘이 없는 줄은 자리가 넓어, 설명 옆에 금액이 못 들어가면 셋째 줄로 내리지 않고 이름을 꺾는다.
 * 아이콘이 있는 줄까지 그러면 '아이패드 프로 13인치…'가 세 줄에서 다섯 줄이 된다.
 */
export function needsOwnLine(name: string, amount: string, { hasIcon = true, hasArrow = false, meta = '' }: RowShape = {}): boolean {
  const full = (ROW.card - (hasIcon ? ROW.icon : 0) - (hasArrow ? ROW.arrow : 0)) / ROW.font;
  const beside = full - ROW.gap / ROW.font - emOf(amount);
  if (!hasIcon && emOf(meta) * META_SCALE > beside) return false;
  return lineCount(name, full) < lineCount(name, Math.max(beside, 3));
}

/**
 * 요약의 큰 금액. 긴 금액은 한 단계 작게, 그래도 넘치면 카드 안쪽 폭에 꼭 맞게 — 잘리는 것보다 작은 편이 낫다.
 * cqi는 부모(`@container`)의 폭이라 화면 폭이나 글자 배율이 무엇이든 카드를 넘지 않는다.
 * isSub는 보조 화면(비교·리포트·연간)의 금액으로 한 단계 작다.
 */
export function heroSize(text: string, isSub = false): { fontSize: string } {
  const rem = text.length >= 15 ? 1.5 : isSub || text.length >= 13 ? 1.875 : 2.25;
  return { fontSize: `min(${rem}rem, ${Math.floor(1000 / emOf(text)) / 10}cqi)` };
}

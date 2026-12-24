const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** 자음 둘을 이어 치면 자판이 한 글자로 묶는다: ㄱㅅ → ㄳ */
const PAIRS: Record<string, string> = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };

const syllable = (char: string) => {
  const code = char.charCodeAt(0) - 0xac00;
  return code >= 0 && code < 11172 ? code : -1;
};
/** 한 글자를 자판에 치는 순서로 푼다: 식 → ㅅㅣㄱ */
const keys = (char: string) => {
  const code = syllable(char);
  if (code < 0) return PAIRS[char] ?? char;
  return CHO[Math.floor(code / 588)] + JUNG[Math.floor((code % 588) / 28)] + JONG[code % 28];
};
const initial = (char: string) => (syllable(char) < 0 ? char : CHO[Math.floor(syllable(char) / 588)]);

/**
 * 이름에 찾는 말이 들어 있는가. 한글을 치는 중간에도 맞는다:
 * '식비'를 치면 ㅅ → 시 → 식 → 십… 을 거치는데, 글자 그대로 견주면 그때마다 목록이 비었다 나타났다 했다.
 * 자음만 치면 첫소리로 찾는다: ㅅㅂ → 식비
 */
export function matchesTyping(name: string, query: string): boolean {
  const typed = [...query.toLowerCase().replace(/\s/g, '')].map(keys).join('');
  const chars = [...name.toLowerCase().replace(/\s/g, '')];
  if (/^[ㄱ-ㅎ]+$/.test(typed)) return chars.map(initial).join('').includes(typed);
  return chars.some((_, i) => chars.slice(i).map(keys).join('').startsWith(typed));
}

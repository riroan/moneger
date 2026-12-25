/** 처음 쓰는 사람이 먼저 찾을 만한 순서. 기본 카테고리의 이름이고, 직접 만든 것은 그 뒤에 온다 */
const COMMON = ['식비', '교통비', '쇼핑', '문화생활', '의료', '통신비', '급여', '부수입', '용돈'];

const commonRank = (name: string) => {
  const index = COMMON.indexOf(name);
  return index < 0 ? COMMON.length : index;
};

/** 요즘 자주 적은 카테고리부터. 횟수가 같으면(처음에는 모두 0) 흔히 쓰는 것부터, 그다음은 받은 순서(가나다순) */
export function byRecentUse<T extends { name: string; recentCount?: number }>(categories: T[]): T[] {
  return [...categories].sort((a, b) => (b.recentCount ?? 0) - (a.recentCount ?? 0) || commonRank(a.name) - commonRank(b.name));
}

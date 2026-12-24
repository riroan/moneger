/** 요즘 자주 적은 카테고리부터. 횟수가 같으면 받은 순서(가나다순) 그대로 */
export function byRecentUse<T extends { recentCount?: number }>(categories: T[]): T[] {
  return [...categories].sort((a, b) => (b.recentCount ?? 0) - (a.recentCount ?? 0));
}

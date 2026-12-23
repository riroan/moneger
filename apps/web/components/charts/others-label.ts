import type { AnalyticsResult } from '@/lib/services/analytics.service';

/** 상위 5개 밖을 모은 선의 이름. '기타'라는 카테고리가 따로 있으면 헷갈리지 않게 */
export function othersLabel(trends: AnalyticsResult['categoryTrends']): string {
  return trends.categories.some((c) => c.name === '기타') ? '그 외' : '기타';
}

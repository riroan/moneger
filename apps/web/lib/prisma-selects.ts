/**
 * Prisma 쿼리에서 사용하는 공통 Select 객체
 */

/**
 * 카테고리 기본 정보 Select
 */
export const CATEGORY_SELECT = {
  id: true,
  name: true,
  type: true,
  color: true,
  icon: true,
} as const;

/**
 * 카테고리 전체 정보 Select (기본 예산 포함)
 */
export const CATEGORY_WITH_BUDGET_SELECT = {
  id: true,
  name: true,
  type: true,
  color: true,
  icon: true,
  defaultBudget: true,
} as const;

/**
 * 증권사 연결 Select — 암호화된 자격증명(ciphertext/iv/authTag/keyVersion)은
 * 절대 노출하지 않는다. 모든 연결 조회는 이 allowlist select를 사용해야 한다.
 */
export const BROKERAGE_CONNECTION_SELECT = {
  id: true,
  broker: true,
  label: true,
  status: true,
  lastSuccessAt: true,
  lastFailureAt: true,
  failureReason: true,
  createdAt: true,
  updatedAt: true,
} as const;

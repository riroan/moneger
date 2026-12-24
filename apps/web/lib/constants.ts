/**
 * 애플리케이션 상수 - @moneger/shared에서 re-export
 */
export {
  PAGINATION,
  AMOUNT_LIMITS,
  SAVINGS_GOAL,
  RECURRING_EXPENSE_LIMITS,
  WISHLIST_LIMITS,
  CATEGORY_LIMITS,
  UNCATEGORIZED_ID,
  Z_INDEX,
  ANIMATION,
  TRANSACTION_TYPES,
  THEME_COLORS,
  CARD_COLORS,
  DEFAULT_CATEGORY,
  API_MESSAGES,
  SORT_OPTIONS,
  API_ENDPOINTS,
} from '@moneger/shared';

export const LOAN_LIMITS = { MAX_COUNT: 20 } as const;

export const ACCOUNT_LIMITS = {
  MAX_COUNT: 30,
  NAME_MAX: 30,
  INSTITUTION_MAX: 30,
  NOTE_MAX: 100,
  MAX_AMOUNT: 100_000_000_000,
};

/** 새로 적는 요청에 붙이는 번호. 같은 번호는 한 번만 적는다(lib/client/post-once.ts ↔ lib/services/create-once.ts) */
export const ONCE_HEADER = 'Idempotency-Key';

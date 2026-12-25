import { errorResponse } from '@/lib/api-utils';

/** 입력이 잘못됐다는 이유. 화면에 보여도 되는 문구만 담는다 */
export class InputError extends Error {}

/** 입력 오류는 400(없는 항목은 404)으로 돌려준다. 그 밖의 오류는 다시 던져 500과 기록으로 남긴다 — DB 오류 원문이 밖으로 나가지 않게 */
export function inputErrorResponse(err: unknown) {
  if (err instanceof InputError) return errorResponse(err.message, /not found$/.test(err.message) ? 404 : 400);
  throw err;
}

import { errorResponse } from '@/lib/api-utils';
import { AccountError } from '@/lib/services/account.service';

/** 계좌 서비스의 검증 오류(AccountError)는 사용자에게 보여 줄 문구라 400으로 그대로 돌려준다 */
export function accountErrorResponse(err: unknown) {
  if (err instanceof AccountError) {
    return errorResponse(err.message, err.message.includes('찾을 수 없습니다') ? 404 : 400);
  }
  throw err;
}

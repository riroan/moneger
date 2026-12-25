import { NextResponse } from 'next/server';
import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { compareMonths } from '@/lib/services/asset-compare.service';
import { parseMonthKey } from '@/lib/utils/asset-month';
import { MONTH_KEY } from '@/lib/utils/month-key';


// 400 응답에는 기계 판별용 code를 담는다. UI가 "미저장 달(복구 안내)"과 "서버/네트워크 실패
// (재시도)"를 문구 매칭 없이 구분해야 하기 때문. 이 라우트 전용이라 errorResponse는 건드리지 않는다.
//   INVALID_MONTH_FORMAT | SAME_MONTH | MONTH_NOT_STORED(+missingMonths)
function badRequest(code: string, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ success: false, error, code, ...extra }, { status: 400 });
}

export const GET = authenticatedHandler('compare monthly assets', async (request, { userId }) => {
  const fromStr = request.nextUrl.searchParams.get('from');
  const toStr = request.nextUrl.searchParams.get('to');

  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  if (!fromStr || !toStr || !MONTH_KEY.test(fromStr) || !MONTH_KEY.test(toStr)) {
    return badRequest('INVALID_MONTH_FORMAT', 'from and to must be YYYY-MM');
  }
  if (fromStr === toStr) {
    return badRequest('SAME_MONTH', 'from and to must be different months');
  }

  // 역순 선택(늦은 달 → 이른 달)은 자동 스왑한다.
  const [earlier, later] = fromStr < toStr ? [fromStr, toStr] : [toStr, fromStr];
  const fromMonthKey = parseMonthKey(earlier);
  const toMonthKey = parseMonthKey(later);
  if (Number.isNaN(fromMonthKey.getTime()) || Number.isNaN(toMonthKey.getTime())) {
    return badRequest('INVALID_MONTH_FORMAT', 'invalid month');
  }

  const outcome = await compareMonths(userId, fromMonthKey, toMonthKey);
  if (!outcome.ok) {
    return badRequest('MONTH_NOT_STORED', '아직 월간 기록이 저장되지 않은 달입니다', {
      missingMonths: outcome.missingMonths,
    });
  }
  return successResponse(outcome.data);
});

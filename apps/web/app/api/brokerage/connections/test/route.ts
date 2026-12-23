import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { consume, tooManyRequests } from '@/lib/rate-limit';
import { testCredentials } from '@/lib/services/brokerage.service';
import { BrokerageError, type Broker } from '@/lib/services/brokerage/types';

const VALID_BROKERS: Broker[] = ['KIS', 'TOSS'];

// POST /api/brokerage/connections/test — 저장 전 "연결 테스트"
export const POST = authenticatedHandler('test brokerage credentials', async (request, { userId }) => {
  const body = await request.json();
  const { broker, credentials } = body ?? {};

  const featureError = await requireFeature(userId, 'BROKERAGE');
  if (featureError) return featureError;
  if (!VALID_BROKERS.includes(broker)) {
    return errorResponse('broker must be KIS or TOSS', 400);
  }
  if (!credentials || typeof credentials !== 'object') {
    return errorResponse('credentials are required', 400);
  }
  const waitSec = consume('BROKERAGE_CREDENTIALS', userId);
  if (waitSec > 0) return tooManyRequests(waitSec, '증권사 연결 시도');

  try {
    await testCredentials(broker, credentials);
    return successResponse({ ok: true });
  } catch (err) {
    if (err instanceof BrokerageError && err.kind === 'auth') {
      return errorResponse('자격증명이 올바르지 않습니다', 400);
    }
    return errorResponse('증권사 연결 확인에 실패했습니다', 400);
  }
});

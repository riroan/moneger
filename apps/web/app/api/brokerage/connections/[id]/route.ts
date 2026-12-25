import {
  errorResponse,
  successResponse,
} from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { consume, tooManyRequests } from '@/lib/rate-limit';
import { deleteConnection, replaceKeys } from '@/lib/services/brokerage.service';
import { BrokerageError, brokerageErrorText } from '@/lib/services/brokerage/types';

// PUT /api/brokerage/connections/[id] — 만료됐거나 다시 발급받은 키로 바꾼다. 계좌와 지난 잔고는 그대로
export const PUT = authenticatedHandlerWithParams<{ id: string }>(
  'replace brokerage keys',
  async (request, { id }, { userId }) => {
    const { credentials } = (await request.json()) ?? {};

    const featureError = await requireFeature(userId, 'BROKERAGE');
    if (featureError) return featureError;
    if (!credentials || typeof credentials !== 'object') {
      return errorResponse('credentials are required', 400);
    }
    const waitSec = consume('BROKERAGE_CREDENTIALS', userId);
    if (waitSec > 0) return tooManyRequests(waitSec, '증권사 연결 시도');

    try {
      const result = await replaceKeys(userId, id, credentials);
      if (!result) return errorResponse('connection not found', 404);
      return successResponse(result);
    } catch (err) {
      if (!(err instanceof BrokerageError)) throw err;
      return errorResponse(brokerageErrorText(err, '증권사에 연결하지 못했습니다. 잠시 뒤에 다시 시도해주세요'), 400);
    }
  }
);

// DELETE /api/brokerage/connections/[id] — 소프트 삭제 + 자격증명 wipe
export const DELETE = authenticatedHandlerWithParams<{ id: string }>(
  'delete brokerage connection',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'BROKERAGE');
    if (featureError) return featureError;

    const result = await deleteConnection(userId, id);
    if (!result) return errorResponse('connection not found', 404);
    return successResponse(result);
  }
);

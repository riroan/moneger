import { NextRequest, NextResponse } from 'next/server';
import { AMOUNT_LIMITS } from '@/lib/constants';
import { logger } from '@/lib/logger';

// 캐시 헤더 옵션
interface CacheOptions {
  maxAge?: number; // 초 단위
  staleWhileRevalidate?: number; // 초 단위
}

/**
 * 캐시 헤더가 포함된 응답 생성
 */
function createResponseWithCache<T>(
  body: T,
  status: number,
  cacheOptions?: CacheOptions
) {
  const headers: Record<string, string> = {};

  if (cacheOptions) {
    const { maxAge = 0, staleWhileRevalidate = 0 } = cacheOptions;
    headers['Cache-Control'] = `private, max-age=${maxAge}, stale-while-revalidate=${staleWhileRevalidate}`;
  }

  return NextResponse.json(body, { status, headers });
}

/**
 * 성공 응답 생성
 */
export function successResponse<T>(data: T, status = 200, cacheOptions?: CacheOptions) {
  return createResponseWithCache({ success: true, data }, status, cacheOptions);
}

/**
 * 성공 응답 with 메시지
 */
export function successResponseWithMessage<T>(data: T, message: string, status = 200) {
  return NextResponse.json({ success: true, data, message }, { status });
}

/**
 * 에러 응답 생성
 */
export function errorResponse(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

/**
 * 목록 응답 생성 (with count)
 */
export function listResponse<T>(data: T[], count: number, status = 200, cacheOptions?: CacheOptions) {
  return createResponseWithCache({ success: true, data, count }, status, cacheOptions);
}

/**
 * 페이지네이션 응답 생성
 */
export function paginatedResponse<T>(
  data: T[],
  count: number,
  nextCursor: string | null,
  hasMore: boolean
) {
  return NextResponse.json({
    success: true,
    data,
    count,
    nextCursor,
    hasMore,
  });
}

/**
 * userId 필수 검증
 */
export function validateUserId(userId: string | null): NextResponse | null {
  if (!userId) {
    return errorResponse('userId is required', 400);
  }
  return null;
}

/**
 * 거래 타입 검증
 */
export function validateTransactionType(type: string | null): NextResponse | null {
  if (!type || (type !== 'INCOME' && type !== 'EXPENSE')) {
    return errorResponse('type must be INCOME or EXPENSE', 400);
  }
  return null;
}

/**
 * 금액 검증
 */
export function validateAmount(amount: number | null | undefined): NextResponse | null {
  // Number()로 한 번 걸러 "abc" 같은 값이 NaN으로 DB까지 내려가 500이 되지 않게
  if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return errorResponse('amount must be greater than 0', 400);
  }
  if (Number(amount) > AMOUNT_LIMITS.TRANSACTION_MAX) {
    return errorResponse('1000억 원을 초과할 수 없습니다', 400);
  }
  if (!Number.isInteger(Number(amount))) {
    return errorResponse('금액은 원 단위로 입력해주세요', 400);
  }
  return null;
}

/**
 * 이름·설명처럼 꼭 있어야 하는 글자 검증. 앞뒤 공백을 뗀 값을 돌려준다.
 * 열 너비(191)를 넘기면 DB 오류로 500이 나므로 여기서 이유를 알려 준다.
 */
export function parseRequiredText(value: unknown, label: string, max = 191): string | NextResponse {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return errorResponse(`${label} 입력해주세요`, 400);
  if (text.length > max) return errorResponse(`${label} ${max}자까지 입력할 수 있습니다`, 400);
  return text;
}

/** 날짜 문자열 검증. '2026-02-30'을 3월 2일로 넘겨 버리지 않게 달력에 있는 날인지도 본다 */
export function isValidDateInput(value: unknown): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  if (Number.isNaN(new Date(value).getTime())) return false;
  const day = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] : undefined;
  return !day || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

/** 예산처럼 0도 되는 금액인지 (글자로 온 숫자도 허용) */
export function isNonNegativeAmount(value: unknown): boolean {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return false;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0;
}

/**
 * year, month 쿼리 파라미터 파싱 및 검증
 */
export function parseYearMonth(searchParams: URLSearchParams): { year: number; month: number } | NextResponse {
  const yearStr = searchParams.get('year');
  const monthStr = searchParams.get('month');

  if (!yearStr || !monthStr) {
    return errorResponse('year and month are required', 400);
  }

  const year = parseInt(yearStr);
  const month = parseInt(monthStr);

  if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
    return errorResponse('유효하지 않은 year 또는 month 값입니다', 400);
  }

  return { year, month };
}

/**
 * NextResponse 타입 가드
 */
export function isErrorResponse(result: unknown): result is NextResponse {
  return result instanceof NextResponse;
}

/**
 * API 라우트 핸들러 래퍼 - try-catch, 에러 로깅을 자동 처리
 */
export function apiHandler(operationName: string, handler: (request: NextRequest) => Promise<NextResponse>) {
  return async (request: NextRequest) => {
    try {
      return await handler(request);
    } catch (error) {
      logger.error(`Failed to ${operationName}`, error);
      return errorResponse(`Failed to ${operationName}`, 500);
    }
  };
}

/**
 * 동적 경로 파라미터가 있는 API 라우트 핸들러 래퍼
 */
export function apiHandlerWithParams<P extends Record<string, string>>(
  operationName: string,
  handler: (request: NextRequest, params: P) => Promise<NextResponse>
) {
  return async (request: NextRequest, { params }: { params: Promise<P> }) => {
    try {
      const resolvedParams = await params;
      return await handler(request, resolvedParams);
    } catch (error) {
      logger.error(`Failed to ${operationName}`, error);
      return errorResponse(`Failed to ${operationName}`, 500);
    }
  };
}

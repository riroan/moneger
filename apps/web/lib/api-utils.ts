import { NextRequest, NextResponse } from 'next/server';
import { AMOUNT_LIMITS } from '@/lib/constants';
import { logger } from '@/lib/logger';
import { rejectUnsafeRequest } from '@/lib/request-guard';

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
export function validateAmount(amount: unknown): NextResponse | null {
  // "abc"·true처럼 숫자가 아닌 값과, 검사(Number)와 저장(parseFloat)이 다르게 읽는 "0x10" 같은 글자를 막는다
  if (!isDecimal(amount) || Number(amount) <= 0) {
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

/** 예산처럼 0도 되는 금액인지 (글자로 온 숫자도 허용) */
export function isNonNegativeAmount(value: unknown): boolean {
  return isDecimal(value) && Number(value) >= 0 && Number(value) <= AMOUNT_LIMITS.TRANSACTION_MAX * 1000;
}

/** 숫자이거나 '1234'·'1.5' 같은 십진수 글자 */
function isDecimal(value: unknown): boolean {
  return typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim());
}

/** 달력에 있는 연·월인지. 13월이나 두 자리 연도는 Date가 다른 달로 넘겨 엉뚱한 곳에 저장된다 */
export function isYearMonth(year: unknown, month: unknown): boolean {
  const [y, m] = [Number(year), Number(month)];
  return isDecimal(year) && isDecimal(month) && Number.isInteger(y) && y >= 1900 && y <= 2999 && Number.isInteger(m) && m >= 1 && m <= 12;
}

/** 주소의 정수. 숫자가 아니면 없는 것으로 친다 */
export function intParam(searchParams: URLSearchParams, name: string): number | undefined {
  const n = parseInt(searchParams.get(name) ?? '', 10);
  return Number.isFinite(n) ? n : undefined;
}

/** 아이콘 이름·색처럼 짧은 글자인지. 없는 것은 괜찮다 */
export function isShortText(...values: unknown[]): boolean {
  return values.every((value) => value == null || (typeof value === 'string' && value.length <= 64));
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

  if (!isYearMonth(year, month)) {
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
      return rejectUnsafeRequest(request) ?? (await handler(request));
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
      const rejected = rejectUnsafeRequest(request);
      if (rejected) return rejected;
      const resolvedParams = await params;
      return await handler(request, resolvedParams);
    } catch (error) {
      logger.error(`Failed to ${operationName}`, error);
      return errorResponse(`Failed to ${operationName}`, 500);
    }
  };
}

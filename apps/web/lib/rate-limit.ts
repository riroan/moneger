import { errorResponse } from '@/lib/api-utils';

/**
 * 시도 횟수 제한. 비밀번호 대입·가입 남발·비싼 외부 호출 반복을 막는다.
 * 서버 메모리에만 둔다 — 컨테이너가 하나일 때 정확하고, 여러 개로 늘리면 한도가 그 수만큼 느슨해진다(DB·Redis로 옮길 것).
 * 막힌 동안의 시도는 창을 늘리지 않는다. 늘리면 남이 계속 두드려 주인을 영영 못 들어오게 할 수 있다.
 */
export interface RateLimit {
  max: number;
  windowMs: number;
}

const MINUTE = 60_000;

export const RATE_LIMITS = {
  /** 한 곳에서 한 계정으로 */
  LOGIN_ACCOUNT_IP: { max: 10, windowMs: 15 * MINUTE },
  /** 여러 곳에서 한 계정으로 */
  LOGIN_ACCOUNT: { max: 50, windowMs: 15 * MINUTE },
  /** 한 곳에서 여러 계정으로. 프록시 뒤라 여러 사람이 같은 주소로 보일 수 있어 넉넉하게 */
  LOGIN_IP: { max: 100, windowMs: 15 * MINUTE },
  SIGNUP_IP: { max: 20, windowMs: 60 * MINUTE },
  /** 누구인지 가릴 주소가 없을 때 모두를 합쳐. 한 사람이 모두의 가입을 막지 못하게 넉넉하게 */
  SIGNUP_ALL: { max: 300, windowMs: 60 * MINUTE },
  /** 로그인한 채 현재 비밀번호를 묻는 곳(변경·탈퇴) */
  PASSWORD_CHECK: { max: 10, windowMs: 15 * MINUTE },
  AI_SUMMARY: { max: 20, windowMs: 60 * MINUTE },
  BROKERAGE_CREDENTIALS: { max: 10, windowMs: 10 * MINUTE },
  BROKERAGE_SYNC: { max: 30, windowMs: 10 * MINUTE },
} satisfies Record<string, RateLimit>;

export type RateLimitName = keyof typeof RATE_LIMITS;

const MAX_KEYS = 10_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function makeRoom(now: number) {
  if (buckets.size < MAX_KEYS) return;
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  // 그래도 가득 차 있으면 가장 먼저 들어온 것부터 비운다
  for (const key of buckets.keys()) {
    if (buckets.size < MAX_KEYS) break;
    buckets.delete(key);
  }
}

/**
 * 한 번 쓴다. 한도를 넘었으면 다시 해도 될 때까지 남은 초, 괜찮으면 0.
 * 확인 전에 먼저 센다 — 나중에 세면 동시에 보낸 요청이 모두 통과한다.
 */
export function consume(name: RateLimitName, id: string, now = Date.now()): number {
  const { max, windowMs } = RATE_LIMITS[name];
  const key = `${name}:${id}`;
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    makeRoom(now);
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.delete(key);
    buckets.set(key, bucket);
  }
  if (bucket.count >= max) return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  bucket.count += 1;
  return 0;
}

/** 성공한 시도는 세지 않는다 */
export function refund(name: RateLimitName, id: string) {
  const bucket = buckets.get(`${name}:${id}`);
  if (bucket && bucket.count > 0) bucket.count -= 1;
}

/** 맞게 들어왔으니 그 계정의 실패 기록을 지운다 */
export function clearLimit(name: RateLimitName, id: string) {
  buckets.delete(`${name}:${id}`);
}

export function tooManyRequests(retryAfterSec: number, what: string) {
  const response = errorResponse(`${what} 횟수를 넘었습니다. ${Math.ceil(retryAfterSec / 60)}분 뒤에 다시 시도해주세요`, 429);
  response.headers.set('Retry-After', String(retryAfterSec));
  return response;
}

/** 테스트용 */
export function __resetRateLimits() {
  buckets.clear();
}

import { createHash } from 'crypto';
import { logger } from '@/lib/logger';
import {
  type Broker,
  type BrokerageAccountRef,
  type BrokerageClient,
  type NormalizedSnapshot,
  BrokerageError,
} from './types';

interface CachedToken {
  token: string;
  /** epoch ms */
  expiresAt: number;
}

/**
 * 모듈 스코프 토큰 캐시. standalone server.js가 떠 있는 동안 요청 간 토큰을 재사용한다
 * (KIS access token ~24h, 과다발급 시 스로틀). 단일 컨테이너 가정 — 수평 확장 시 DB 영속화로
 * 업그레이드(설계 문서 참고). key = `${broker}:${appKey}` 등 구현체가 정한 캐시 키.
 */
const tokenCache = new Map<string, CachedToken>();

/** 만료 60초 전부터는 재발급 (네트워크 지연 마진). */
const EXPIRY_MARGIN_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRIES = 2;

/**
 * KIS는 토큰이 만료됐거나(EGW00123) 틀렸다고(EGW00121) 500으로 답한다. 장애로 보면 못 쓰는 토큰을
 * 캐시 만료 시각까지 계속 써서 그동안 모든 동기화가 실패한다 — 인증 실패로 보고 토큰을 새로 받는다.
 */
const TOKEN_REJECTED = new Set(['EGW00121', 'EGW00123']);
/** 토큰 발급은 1분에 한 번. 403으로 오지만 키가 틀린 것이 아니라 잠시 뒤 다시 하면 된다 */
const TOKEN_THROTTLED = 'EGW00133';

export abstract class BaseBrokerageClient implements BrokerageClient {
  abstract readonly broker: Broker;

  /**
   * 토큰 캐시 키. 시크릿은 그대로 넣지 말고 secretTag로 넣는다 — 식별자만 쓰면 남의 앱 키를 아는 사람이
   * 틀린 시크릿으로도 캐시된 토큰을 받아 그 사람의 계좌를 볼 수 있다.
   */
  protected abstract tokenCacheKey(): string;

  protected secretTag(secret: unknown): string {
    return createHash('sha256').update(String(secret)).digest('hex').slice(0, 32);
  }

  /** 증권사별 토큰 발급. 만료 시각(epoch ms) 포함. */
  protected abstract fetchToken(): Promise<CachedToken>;

  abstract listAccounts(): Promise<BrokerageAccountRef[]>;
  abstract getAccountSnapshot(account: BrokerageAccountRef): Promise<NormalizedSnapshot>;

  /**
   * 자격증명 유효성 = 유효한 토큰을 얻을 수 있는지. 실패 시 throw.
   * 캐시된 토큰이 있으면 재사용한다 — KIS는 토큰을 1분당 1회만 발급하므로,
   * "연결 테스트" 직후 "저장"이 토큰을 강제 재발급하면 throttle(403)에 걸린다.
   */
  async validateCredentials(): Promise<void> {
    // 열쇠만 본다. 계좌번호가 맞는지는 잔고를 받아 봐야 안다
    await this.getToken();
  }

  /** 캐시된 토큰을 반환하거나 발급. forceRefresh=true면 무시하고 새로 발급. */
  protected async getToken(forceRefresh = false): Promise<string> {
    const key = this.tokenCacheKey();
    const cached = tokenCache.get(key);
    if (!forceRefresh && cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return cached.token;
    }
    const fresh = await this.fetchToken();
    tokenCache.set(key, fresh);
    return fresh.token;
  }

  /**
   * 인증이 필요한 JSON 호출. 캐시된 토큰으로 요청을 만들어 보내고, auth(401/403, KIS는 500+코드) 실패면
   * 토큰을 강제 재발급해 한 번 더 시도한다 — 만료 시각 전에 서버가 토큰을 무효화한 경우 자가 복구.
   * `build`는 매번 호출돼 최신 토큰으로 요청을 다시 만든다.
   */
  protected async authedJson<T>(
    build: (token: string) => { url: string; init: RequestInit },
    opts: { timeoutMs?: number; retries?: number } = {}
  ): Promise<T> {
    const first = build(await this.getToken());
    try {
      return await this.httpJson<T>(first.url, first.init, opts);
    } catch (err) {
      if (!(err instanceof BrokerageError) || err.kind !== 'auth') throw err;
      const retry = build(await this.getToken(true));
      return await this.httpJson<T>(retry.url, retry.init, opts);
    }
  }

  /**
   * JSON HTTP 호출 + 타임아웃 + 백오프 재시도(네트워크/5xx). 4xx는 즉시 실패.
   * 시크릿 누출 방지를 위해 응답 본문은 에러 메시지에 넣지 않는다.
   */
  protected async httpJson<T>(
    url: string,
    init: RequestInit,
    opts: { timeoutMs?: number; retries?: number } = {}
  ): Promise<T> {
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const retries = opts.retries ?? DEFAULT_RETRIES;

    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { ...init, signal: controller.signal });

        if (res.status === 429) {
          throw new BrokerageError('rate limited', 'rate_limit', this.broker);
        }
        if (res.status >= 500) {
          // 5xx는 재시도 대상. 원인 구분용으로 증권사 에러 코드(msg_cd/msg1)만 붙인다 — 본문 전체는 넣지 않음
          const body = (await res.json().catch(() => null)) as { msg_cd?: string; msg1?: string } | null;
          const detail = [body?.msg_cd, body?.msg1].filter(Boolean).join(' ');
          const kind = TOKEN_REJECTED.has(body?.msg_cd ?? '') ? 'auth' : 'upstream';
          throw new BrokerageError(`upstream ${res.status}${detail ? ` ${detail}` : ''}`, kind, this.broker);
        }
        if (res.status === 401 || res.status === 403) {
          const body = (await res.json().catch(() => null)) as { error_code?: string; msg_cd?: string } | null;
          if ((body?.error_code ?? body?.msg_cd) === TOKEN_THROTTLED) {
            throw new BrokerageError('token issuance throttled', 'rate_limit', this.broker);
          }
          throw new BrokerageError('unauthorized', 'auth', this.broker);
        }
        if (!res.ok) {
          throw new BrokerageError(`http ${res.status}`, 'upstream', this.broker);
        }
        try {
          return (await res.json()) as T;
        } catch {
          throw new BrokerageError('invalid json response', 'parse', this.broker);
        }
      } catch (err) {
        lastErr = err;
        const retriable =
          err instanceof BrokerageError
            ? err.kind === 'upstream' || err.kind === 'rate_limit'
            : true; // 네트워크/abort 등
        if (err instanceof BrokerageError && err.kind === 'auth') {
          throw err; // 인증 실패는 재시도 무의미
        }
        if (attempt < retries && retriable) {
          await sleep(backoffMs(attempt));
          continue;
        }
        break;
      } finally {
        // 머리말만 오고 본문이 멈춰도 끊기게, 본문까지 읽은 뒤에 푼다
        clearTimeout(timer);
      }
    }
    // 끊김을 알리는 것은 연결을 맡은 쪽(syncConnection)이다 — 여기서도 error로 남기면 한 번의 실패가 두 번 울린다
    logger.warn(`[brokerage:${this.broker}] http call failed`, { reason: (lastErr as Error)?.message });
    if (lastErr instanceof BrokerageError) throw lastErr;
    throw new BrokerageError('request failed', 'network', this.broker);
  }
}

function backoffMs(attempt: number): number {
  return Math.min(2000, 250 * 2 ** attempt);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 테스트용 토큰 캐시 초기화. */
export function __clearTokenCache(): void {
  tokenCache.clear();
}

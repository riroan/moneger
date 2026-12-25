'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { bootFetch } from './boot';
import { errorText } from './error-text';
import { reportSignedOut } from './signed-out';

/**
 * 화면용 GET 캐시. 다시 온 화면은 지난 데이터를 바로 보여 주고, 뒤에서 새로 받아 바뀐 것만 갈아 끼운다.
 * 금융 데이터라 메모리에만 둔다(새로고침·로그아웃하면 사라진다). 저장(localStorage·서비스워커)하지 않는다.
 */
interface Entry {
  data?: unknown;
  /** 같은 응답이면 다시 그리지 않으려고 비교하는 원문 */
  raw?: string;
  error: string | null;
  /** 서버에서 확인한 시각. 짐작으로 넣어 둔 값(primeApi)에는 없다 */
  checkedAt?: number;
}

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Map<string, Set<() => void>>();
/** 어느 주소든 바뀌면 알릴 곳(useOutdated) */
const outdatedListeners = new Set<() => void>();

const DEFAULT_ERROR = '불러오지 못했습니다';
const NOT_FOUND_ERROR = '찾을 수 없습니다. 이미 삭제되었을 수 있습니다';

function write(url: string, entry: Entry) {
  entries.set(url, entry);
  listeners.get(url)?.forEach((notify) => notify());
  outdatedListeners.forEach((notify) => notify());
}

const isOutdated = () =>
  [...listeners].some(([url, set]) => {
    const entry = entries.get(url);
    return set.size > 0 && entry?.error != null && entry.data !== undefined;
  });

/** 지금 화면에 새로 받지 못한 옛 값이 있는가. 저장은 됐는데 숫자가 그대로면 저장이 안 된 줄 알고 또 적는다 */
export function useOutdated(): boolean {
  return useSyncExternalStore(
    (notify) => {
      outdatedListeners.add(notify);
      return () => {
        outdatedListeners.delete(notify);
      };
    },
    isOutdated,
    () => false
  );
}

/** 마지막으로 물었을 때 답을 받았는가 */
export const isApiFresh = (url: string) => entries.get(url)?.error === null;

/** 받아서 캐시에 넣는다. force면 진행 중인 요청이 있어도 새로 받는다(저장 직후 — 앞 요청은 저장 전 값이다). */
export function loadApi(url: string, { force = false }: { force?: boolean } = {}): Promise<void> {
  const running = inflight.get(url);
  if (running && !force) return running;

  // 옛 값을 보여 주며 다시 묻는 동안에는 '못 받았습니다'를 거둔다
  const known = entries.get(url);
  if (known?.error && known.data !== undefined) write(url, { ...known, error: null });

  let isGone = false;
  const isLatest = () => inflight.get(url) === promise;
  const promise: Promise<void> = (async () => {
    // promise 변수가 잡힌 뒤에 이어가도록 한 틱 미룬다
    await Promise.resolve();
    try {
      const res = await bootFetch(url);
      reportSignedOut(res);
      const json = await res.json().catch(() => null);
      if (!json || json.success === false || res.ok === false) {
        isGone = res.status === 404;
        throw new Error(errorText(json?.error, res.status === 404 ? NOT_FOUND_ERROR : DEFAULT_ERROR));
      }
      if (!isLatest()) return;
      const raw = JSON.stringify(json.data);
      const prev = entries.get(url);
      if (prev?.raw === raw && !prev.error) {
        prev.checkedAt = Date.now();
        return;
      }
      write(url, { data: json.data, raw, error: null, checkedAt: Date.now() });
    } catch (error) {
      if (!isLatest()) return;
      const message = errorText(error, DEFAULT_ERROR);
      // 지워진 것은 옛 값도 버린다 — 삭제한 그룹이 '뒤로'를 누르면 되살아나 보였다
      write(url, isGone ? { error: message } : { ...entries.get(url), error: message });
    } finally {
      if (isLatest()) inflight.delete(url);
    }
  })();
  inflight.set(url, promise);
  return promise;
}

/** 이미 아는 값을 넣어 둔다(예: 지난번 요금제) */
export function primeApi(url: string, data: unknown) {
  if (entries.has(url)) return;
  write(url, { data, raw: JSON.stringify(data), error: null });
}

/** 직접 받은 응답을 넣어 둔다 — 목록 첫 페이지처럼 data 말고도 필요한 응답 */
export function putApi(url: string, data: unknown) {
  write(url, { data, error: null });
}

export function peekApi<T>(url: string): T | undefined {
  return entries.get(url)?.data as T | undefined;
}

/** 지금 화면이 보고 있는 것을 모두 새로 받는다 — 내역이 바뀌면 고정비·그룹·계좌 숫자도 같이 바뀐다 */
export function refreshMountedApi() {
  listeners.forEach((set, url) => {
    if (set.size > 0) void loadApi(url, { force: true });
  });
}

/**
 * 저장한 뒤 새 목록을 잠깐만 기다린다. 기다리지 않으면 창이 닫힌 자리에 옛 목록이 보였다 바뀌고,
 * 끝까지 기다리면 그 사이 신호가 끊겼을 때 이미 저장된 창이 20초 동안 '저장 중…'에 머문다.
 */
export const settle = (reload: Promise<unknown>, limitMs = 800): Promise<unknown> =>
  Promise.race([reload, new Promise((resolve) => setTimeout(resolve, limitMs))]);

/** 받아 둔 적이 있을 때만 뒤에서 새로 받는다 — 지금 화면에 없는 '최근 기록'이 다음에 열 때 뒤바뀌지 않게 */
export function refreshCachedApi(url: string) {
  if (entries.has(url)) void loadApi(url, { force: true });
}

/** 로그아웃·계정 전환: 앞 사람 데이터를 남기지 않는다 */
export function clearApiCache() {
  entries.clear();
  inflight.clear();
  listeners.forEach((set) => set.forEach((notify) => notify()));
}

export interface ApiState<T> {
  data: T | undefined;
  /** 보여 줄 데이터가 하나도 없을 때만 true — 갱신 중에는 지난 데이터를 그대로 둔다 */
  isLoading: boolean;
  /** keepPrevious일 때, 새 주소의 답이 오기 전 앞 데이터를 보여 주는 중 */
  isStale: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

const noSubscribe = () => () => {};

interface UseApiOptions {
  /** 달·기간을 바꿀 때 뼈대로 돌아가지 않고 앞 화면을 흐리게 남긴다 */
  keepPrevious?: boolean;
  /** 이 시간(ms) 안에 확인한 값이면 화면을 옮길 때 다시 묻지 않는다 — 요금제처럼 거의 안 바뀌는 것만 */
  maxAge?: number;
}

export function useApi<T>(url: string | null, { keepPrevious = false, maxAge = 0 }: UseApiOptions = {}): ApiState<T> {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!url) return noSubscribe();
      let set = listeners.get(url);
      if (!set) listeners.set(url, (set = new Set()));
      set.add(notify);
      return () => {
        set.delete(notify);
      };
    },
    [url]
  );
  const entry = useSyncExternalStore(
    subscribe,
    () => (url ? entries.get(url) : undefined),
    () => undefined
  );

  useEffect(() => {
    if (!url) return;
    const checkedAt = entries.get(url)?.checkedAt;
    if (maxAge > 0 && checkedAt !== undefined && Date.now() - checkedAt < maxAge) return;
    void loadApi(url);
  }, [url, maxAge]);

  const refetch = useCallback(() => (url ? loadApi(url, { force: true }) : Promise.resolve()), [url]);

  const fresh = entry?.data as T | undefined;
  const error = entry?.error ?? null;
  const [previous, setPrevious] = useState<T | undefined>(undefined);
  if (keepPrevious && fresh !== undefined && fresh !== previous) setPrevious(fresh);

  const isStale = keepPrevious && url !== null && fresh === undefined && !error && previous !== undefined;
  const data = fresh ?? (isStale ? previous : undefined);
  return {
    data,
    isLoading: url !== null && data === undefined && !error,
    isStale,
    error,
    refetch,
  };
}

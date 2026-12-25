/** 약한 신호에서는 요청이 답도 오류도 없이 매달린다(사파리 1분, 크롬 5분). 그만 기다리고 다시 시도할 수 있게 */
export const LOAD_LIMIT_MS = 20_000;
/** 저장은 다시 보내도 두 번 적히지 않으므로(postOnce) 더 일찍 놓아준다 */
export const SAVE_LIMIT_MS = 15_000;
/** 증권사에 여러 번 묻는 동기화. 신호가 좋아도 오래 걸린다 */
export const SYNC_LIMIT_MS = 60_000;

/** `signal`에 시간제한을 더한다. 지원하지 않는 옛 브라우저에서는 제한 없이 */
export function withTimeLimit(ms: number, signal?: AbortSignal | null): AbortSignal | undefined {
  const limit = AbortSignal.timeout?.(ms);
  if (!signal || !limit) return signal ?? limit;
  return AbortSignal.any?.([signal, limit]) ?? signal;
}

/** 이만큼 기다려도 답이 없으면 화면이 멈춘 것이 아니라고 알린다 */
const SLOW_MS = 6_000;
/** 증권사·AI의 답을 기다리는 주소. 신호가 좋아도 오래 걸린다 */
const WAITS_OUTSIDE = /^\/api\/(brokerage|assets\/ai-summary)/;

let slowCount = 0;
const listeners = new Set<() => void>();

function add(change: 1 | -1) {
  slowCount += change;
  listeners.forEach((notify) => notify());
}

/** 불러오기 하나를 지켜본다. 약한 신호에서는 '다시 시도'가 나올 때까지 20초 동안 뼈대만 보였다 */
export async function watchSlow<T>(url: string, request: Promise<T>): Promise<T> {
  if (WAITS_OUTSIDE.test(url)) return request;
  let isSlow = false;
  const timer = setTimeout(() => {
    isSlow = true;
    add(1);
  }, SLOW_MS);
  try {
    return await request;
  } finally {
    clearTimeout(timer);
    if (isSlow) add(-1);
  }
}

export const hasSlowLoad = () => slowCount > 0;

export function onSlowLoad(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

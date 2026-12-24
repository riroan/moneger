const KEY = 'moneger.reloadedAt';
const GAP_MS = 60_000;

/** 화면 조각을 받지 못한 오류인가. 앱을 켜 둔 사이 새 버전이 올라가면 옛 조각은 서버에서 사라진다 */
export function isMissingChunk(error: Error): boolean {
  return /chunk|dynamically imported module|importing a module script/i.test(`${error.name} ${error.message}`);
}

/** 새로 열면 풀릴 오류인가 — 인터넷이 이어져 있고, 방금 새로 열어 본 것이 아닐 때만(되풀이하지 않게) */
export function shouldReload(error: Error, now: number = Date.now()): boolean {
  if (!isMissingChunk(error) || !navigator.onLine) return false;
  try {
    return now - Number(sessionStorage.getItem(KEY) ?? 0) > GAP_MS;
  } catch {
    // 적어 둘 곳이 없으면 되풀이를 막지 못한다
    return false;
  }
}

export function reloadOnce(now: number = Date.now()) {
  sessionStorage.setItem(KEY, String(now));
  window.location.reload();
}

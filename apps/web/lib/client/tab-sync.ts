/**
 * 같은 브라우저에 띄운 다른 탭과 맞춘다.
 * - changed: 한 탭에서 적은 내역이 다른 탭에는 1분 넘게 비웠다 와야 보였다
 * - signedOut: 한 탭에서 로그아웃해도 다른 탭에는 금액이 그대로 떠 있었다
 */
const KEYS = { changed: 'moneger.changedAt', signedOut: 'moneger.signedOutAt' };
type TabEvent = keyof typeof KEYS;

export function tellOtherTabs(event: TabEvent) {
  try {
    localStorage.setItem(KEYS[event], String(Date.now()));
  } catch {
    // 저장소를 막아 둔 브라우저에서는 탭마다 따로 돈다
  }
}

/** 이 탭도 새로 받게 한다 — 고치려던 것이 다른 기기에서 이미 지워졌으면 뒤의 목록에 없는 줄이 남아 있다 */
export const refreshThisTab = () =>
  window.dispatchEvent(new StorageEvent('storage', { key: KEYS.changed, newValue: String(Date.now()) }));

/** 다른 탭이 알릴 때마다 부른다. storage 이벤트는 바꾼 탭 자신에게는 오지 않는다 */
export function onOtherTab(event: TabEvent, listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEYS[event] && e.newValue) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

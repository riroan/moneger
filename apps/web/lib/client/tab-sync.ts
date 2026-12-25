/** 같은 브라우저에 띄운 다른 탭과 맞춘다. 한 탭에서 적은 내역이 다른 탭에는 1분 넘게 비웠다 와야 보였다 */
const KEY = 'moneger:changedAt';

/** 저장·수정·삭제한 뒤 다른 탭에 알린다 */
export function tellOtherTabs() {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // 저장소를 막아 둔 브라우저에서는 전처럼 따로 돈다
  }
}

/** 다른 탭이 알릴 때마다 부른다. storage 이벤트는 바꾼 탭 자신에게는 오지 않는다 */
export function onOtherTabChange(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

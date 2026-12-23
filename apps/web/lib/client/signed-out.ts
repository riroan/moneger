const EVENT = 'moneger:signed-out';

/** 화면 데이터를 받다가 401을 만나면 알린다 — MainLayout이 세션을 다시 확인하고 로그인 화면으로 보낸다 */
export function reportSignedOut(res: Response) {
  if (res.status === 401) window.dispatchEvent(new Event(EVENT));
}

export function onSignedOut(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

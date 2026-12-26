/**
 * 떠 있는 시트·확인창·펼친 목록을 열린 순서대로 쌓아 두고, Esc와 기기의 '뒤로'를 맨 위 것만 닫는 데 쓴다.
 *
 * '뒤로'는 히스토리에 문지기 항목을 하나 끼워 받는다. 창이 몇 겹이든 하나면 된다.
 *   홈 ── 홈(문지기) : 창이 떠 있을 때 뒤로 → 홈으로 내려오며 맨 위 창만 닫는다
 * 버튼으로 닫으면 문지기는 그대로 남는다(여기서 history.back()을 부르면 메뉴에서 고른 화면 이동을 Next가 버린다).
 * 남은 문지기는 다음 창이 다시 쓰고, 그 위에서 뒤로를 누르면 한 번 더 물러나 사용자에게는 한 번으로 보인다.
 */
interface Layer {
  close: () => void;
}

const KEY = '__dialogGuard';
const layers: Layer[] = [];

const isGuard = (state: unknown) => Boolean((state as Record<string, unknown> | null)?.[KEY]);

let onGuard = false;
let guardHref = '';
let leaving: (() => void) | null = null;
let leavingDone: Promise<void> | null = null;
let movedBackAt = 0;

/** 방금 '뒤로'(또는 앞으로)로 이 화면에 왔는지. 메뉴로 온 것과 달리 보던 자리에서 이어 보여야 한다 */
export const isComingBack = () => Date.now() - movedBackAt < 2000;

/** 지금 히스토리 항목이 문지기인지 다시 본다. 화면이 바뀔 때마다 부른다 */
export function syncDialogGuard() {
  onGuard = isGuard(window.history.state);
  guardHref = window.location.href;
}

/** 창이 떠 있으면 문지기를 끼운다. 떠 있는 채로 `leaveDialogGuard` 뒤에 주소를 바꿨으면 다시 불러야 '뒤로'가 창을 닫는다 */
export function ensureGuard() {
  if (layers.length === 0 || isGuard(window.history.state)) return;
  // Next가 넣어 둔 값(__NA 등)을 지키지 않으면 돌아왔을 때 화면을 통째로 새로 받는다
  window.history.pushState({ ...window.history.state, [KEY]: true }, '');
  syncDialogGuard();
}

function onPopState(event: PopStateEvent) {
  const cameOffGuard = onGuard && window.location.href === guardHref && !isGuard(event.state);
  syncDialogGuard();
  if (leaving) {
    event.stopImmediatePropagation();
    leaving();
    return;
  }
  if (!cameOffGuard) {
    movedBackAt = Date.now();
    return;
  }

  // 같은 화면 안에서 한 칸 내려온 것이라 라우터가 할 일은 없다
  event.stopImmediatePropagation();
  if (layers.length === 0) {
    window.history.back();
    return;
  }
  layers[layers.length - 1].close();
  // 아래에 창이 더 있거나, 저장 중이라 닫히지 않았으면 다시 지킨다
  setTimeout(ensureGuard, 50);
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') layers[layers.length - 1]?.close();
}

if (typeof window !== 'undefined') {
  syncDialogGuard();
  // 라우터보다 먼저 받아야 막을 수 있다
  window.addEventListener('popstate', onPopState, true);
  window.addEventListener('keydown', onKeyDown);
}

/**
 * 창에서 고른 값으로 같은 화면의 주소를 바꾸기(router.replace) 전에 부른다.
 * 문지기 위에서 바꾸면 새 주소가 문지기 자리에 들어가고 옛 주소가 밑에 남아, 뒤로를 고른 횟수만큼 눌러야 했다.
 */
export function leaveDialogGuard(): Promise<void> {
  // 물러나는 중에 또 부르면 두 칸 물러나 화면을 벗어난다
  if (leavingDone) return leavingDone;
  if (!isGuard(window.history.state)) return Promise.resolve();
  leavingDone = new Promise((resolve) => {
    leaving = () => {
      leaving = null;
      leavingDone = null;
      resolve();
    };
    window.history.back();
  });
  return leavingDone;
}

const openListeners = new Set<() => void>();

/** 창이 새로 열릴 때마다 부른다. 돌려받은 함수로 그만 듣는다 */
export function onDialogOpen(listener: () => void): () => void {
  openListeners.add(listener);
  return () => {
    openListeners.delete(listener);
  };
}

/** 창을 맨 위에 올린다. 돌려받은 함수로 내린다 */
export function pushDialogLayer(close: () => void): () => void {
  const layer = { close };
  const opener = document.activeElement;
  layers.push(layer);
  ensureGuard();
  openListeners.forEach((listener) => listener());
  return () => {
    layers.splice(layers.indexOf(layer), 1);
    // 메뉴·달 목록을 닫으면 초점이 화면 맨 앞으로 떨어져, Tab이 처음부터 다시 돌았다. 연 버튼으로 돌려준다(글자 칸이면 키보드가 다시 올라오므로 두고)
    if (!(opener instanceof HTMLButtonElement)) return;
    requestAnimationFrame(() => {
      // 본문의 빈 곳을 눌러 닫으면 본문(main)이 초점을 받는다
      const isNowhere = document.activeElement === document.body || document.activeElement?.tagName === 'MAIN';
      if (isNowhere && opener.isConnected) opener.focus({ preventScroll: true });
    });
  };
}

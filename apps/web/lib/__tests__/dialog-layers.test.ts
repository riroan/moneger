import { pushDialogLayer, syncDialogGuard } from '@/lib/client/dialog-layers';

// jsdom의 history.back()은 비동기다. 닫은 뒤 다시 지키는 데 걸리는 시간(50ms)까지 기다린다
const back = async () => {
  window.history.back();
  await new Promise((resolve) => setTimeout(resolve, 150));
};

describe('dialog-layers (기기 뒤로 = 맨 위 창 닫기)', () => {
  it('뒤로는 맨 위 창만 닫고 화면은 그대로, 다 닫힌 뒤의 뒤로는 앞 화면으로 간다', async () => {
    window.history.replaceState({ __NA: true }, '', '/');
    window.history.pushState({ __NA: true }, '', '/transactions');
    syncDialogGuard();
    const router = jest.fn();
    window.addEventListener('popstate', router);

    const closed: string[] = [];
    const popSheet = pushDialogLayer(() => { closed.push('sheet'); popSheet(); });
    const popConfirm = pushDialogLayer(() => { closed.push('confirm'); popConfirm(); });
    expect(window.history.state.__NA).toBe(true);

    await back();
    expect(closed).toEqual(['confirm']);
    expect(window.location.pathname).toBe('/transactions');

    await back();
    expect(closed).toEqual(['confirm', 'sheet']);
    expect(window.location.pathname).toBe('/transactions');
    expect(router).not.toHaveBeenCalled();

    await back();
    expect(window.location.pathname).toBe('/');
    window.removeEventListener('popstate', router);
  });

  it('버튼으로 닫은 뒤의 뒤로는 한 번에 앞 화면으로 간다', async () => {
    window.history.replaceState({ __NA: true }, '', '/');
    window.history.pushState({ __NA: true }, '', '/savings');
    syncDialogGuard();
    pushDialogLayer(() => {})();
    pushDialogLayer(() => {})(); // 남은 자리를 다시 쓴다

    await back();
    expect(window.location.pathname).toBe('/');
  });
});

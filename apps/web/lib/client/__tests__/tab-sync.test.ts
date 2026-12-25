import { onOtherTab, tellOtherTabs } from '../tab-sync';

// 브라우저는 바꾼 탭이 아닌 다른 탭에만 storage 이벤트를 보낸다 — 다른 탭에서 온 것을 흉내 낸다
const fromOtherTab = (key: string, newValue: string | null) => window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

describe('탭 맞추기', () => {
  it('다른 탭이 알린 일만, 그 일을 듣는 쪽에만 전한다', () => {
    const onChanged = jest.fn();
    const onSignedOut = jest.fn();
    const stop = onOtherTab('changed', onChanged);
    onOtherTab('signedOut', onSignedOut);

    fromOtherTab('moneger.changedAt', '1');
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onSignedOut).not.toHaveBeenCalled();

    // 탈퇴하며 기록을 지운 것은 알림이 아니다
    fromOtherTab('moneger.changedAt', null);
    stop();
    fromOtherTab('moneger.changedAt', '2');
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('알리면 그 탭이 듣는 자리에 시각을 남긴다', () => {
    tellOtherTabs('signedOut');
    expect(Number(localStorage.getItem('moneger.signedOutAt'))).toBeGreaterThan(0);
  });
});

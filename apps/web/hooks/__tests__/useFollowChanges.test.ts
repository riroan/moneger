import { renderHook } from '@testing-library/react';
import { useFollowChanges } from '../useFollowChanges';

const show = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};
const otherTabSaved = () => window.dispatchEvent(new StorageEvent('storage', { key: 'moneger.changedAt', newValue: '1' }));

describe('useFollowChanges', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    show('visible');
    jest.useRealTimers();
  });

  it('1분 넘게 숨어 있다 돌아왔을 때만 새로 받는다', () => {
    const refresh = jest.fn();
    renderHook(() => useFollowChanges(refresh, true));
    show('hidden');
    jest.advanceTimersByTime(30_000);
    show('visible');
    expect(refresh).not.toHaveBeenCalled();
    show('hidden');
    jest.advanceTimersByTime(61_000);
    show('visible');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('숨은 동안 다른 탭이 여러 번 저장해도 돌아왔을 때 한 번 받는다', () => {
    const refresh = jest.fn();
    renderHook(() => useFollowChanges(refresh, true));
    otherTabSaved();
    expect(refresh).toHaveBeenCalledTimes(1);
    show('hidden');
    otherTabSaved();
    otherTabSaved();
    expect(refresh).toHaveBeenCalledTimes(1);
    show('visible');
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('로그인 전에는 듣지 않는다', () => {
    const refresh = jest.fn();
    renderHook(() => useFollowChanges(refresh, false));
    otherTabSaved();
    window.dispatchEvent(new Event('online'));
    expect(refresh).not.toHaveBeenCalled();
  });
});

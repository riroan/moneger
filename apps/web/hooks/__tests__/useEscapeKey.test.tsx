import { fireEvent, renderHook } from '@testing-library/react';
import { useEscapeKey } from '../useEscapeKey';

describe('useEscapeKey', () => {
  it('겹쳐 있으면 나중에 열린 것만 닫는다', () => {
    const closeSheet = jest.fn();
    const closeConfirm = jest.fn();
    renderHook(() => useEscapeKey(true, closeSheet));
    const confirm = renderHook(({ open }) => useEscapeKey(open, closeConfirm), { initialProps: { open: false } });

    confirm.rerender({ open: true });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeConfirm).toHaveBeenCalledTimes(1);
    expect(closeSheet).not.toHaveBeenCalled();

    confirm.rerender({ open: false });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(closeConfirm).toHaveBeenCalledTimes(1);
  });

  it('다시 그려져 콜백이 바뀌어도 순서는 그대로, 최신 콜백을 부른다', () => {
    const first = jest.fn();
    const second = jest.fn();
    const closeConfirm = jest.fn();
    const sheet = renderHook(({ cb }) => useEscapeKey(true, cb), { initialProps: { cb: first } });
    const confirm = renderHook(() => useEscapeKey(true, closeConfirm));

    sheet.rerender({ cb: second });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeConfirm).toHaveBeenCalledTimes(1);

    confirm.unmount();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

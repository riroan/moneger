import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider, useToast, type ToastType } from '@/contexts/ToastContext';
import { pushDialogLayer } from '@/lib/client/dialog-layers';
import { ToastContainer } from '../Toast';
import ThemeSwitch from '../layout/ThemeSwitch';

describe('ThemeSwitch (KRDS 토글 스위치)', () => {
  beforeEach(() => localStorage.clear());

  it('행 전체가 switch이고 레이블은 상태와 무관하게 고정, 누르면 aria-checked가 바뀐다', () => {
    render(
      <ThemeProvider>
        <ThemeSwitch />
      </ThemeProvider>
    );

    const sw = screen.getByRole('switch', { name: '다크 모드' });
    expect(sw).toHaveAttribute('aria-checked', 'true'); // 기본 다크

    fireEvent.click(sw);
    expect(screen.getByRole('switch', { name: '다크 모드' })).toHaveAttribute('aria-checked', 'false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});

function Trigger({ message, type, onAction, isShortcut }: { message: string; type: ToastType; onAction?: () => void; isShortcut?: boolean }) {
  const { showToast } = useToast();
  return (
    <button onClick={() => showToast(message, type, onAction ? { action: { label: '되돌리기', onClick: onAction, isShortcut } } : undefined)}>
      show
    </button>
  );
}

function renderToast(type: ToastType) {
  render(
    <ToastProvider>
      <Trigger message="메시지" type={type} />
      <ToastContainer />
    </ToastProvider>
  );
  fireEvent.click(screen.getByText('show'));
}

describe('Toast (KRDS 토스트)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('정보는 status(polite)로, 오류는 alert로 알린다', () => {
    renderToast('success');
    expect(screen.getByRole('status')).toHaveTextContent('메시지');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('오류는 정보보다 오래(3초 넘게) 남는다', () => {
    renderToast('error');
    expect(screen.getByRole('alert')).toHaveTextContent('메시지');

    act(() => jest.advanceTimersByTime(3200));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1000));
    act(() => jest.advanceTimersByTime(600));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('새 알림이 앞 알림을 갈아 끼우고, 되돌리기가 있는 것만 남는다', () => {
    render(
      <ToastProvider>
        <Trigger message="삭제했습니다" type="info" onAction={jest.fn()} />
        <Trigger message="추가했습니다" type="success" onAction={jest.fn()} isShortcut />
        <Trigger message="저장하지 못했습니다" type="error" />
        <ToastContainer />
      </ToastProvider>
    );
    const [remove, add, fail] = screen.getAllByText('show');
    [add, remove, fail, fail].forEach((button) => fireEvent.click(button));
    expect(screen.queryByText('추가했습니다')).not.toBeInTheDocument();
    expect(screen.getByText('삭제했습니다')).toBeInTheDocument();
    expect(screen.getAllByText('저장하지 못했습니다')).toHaveLength(1);
  });

  it('잇달아 지우면 되돌리기는 하나로 합치고, 누르면 모두 되돌린다', () => {
    const onAction = jest.fn();
    let n = 0;
    function Delete() {
      const { showToast } = useToast();
      return (
        <button onClick={() => showToast('내역을 삭제했습니다', 'info', { action: { label: '되돌리기', ids: [`t${++n}`], together: (count) => `내역 ${count}건을 삭제했습니다`, onClick: onAction } })}>
          delete
        </button>
      );
    }
    render(
      <ToastProvider>
        <Delete />
        <ToastContainer />
      </ToastProvider>
    );
    [1, 2, 3].forEach(() => fireEvent.click(screen.getByText('delete')));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByText('내역 3건을 삭제했습니다')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(onAction).toHaveBeenCalledWith(['t1', 't2', 't3']);
  });

  it('창을 열면 읽은 완료 알림은 거두고, 창과 함께 띄운 것과 오류는 남긴다', () => {
    renderToast('success');
    act(() => void pushDialogLayer(() => {}));
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1200));
    act(() => void pushDialogLayer(() => {}));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('정보형은 3초 안에 사라진다', () => {
    renderToast('info');
    act(() => jest.advanceTimersByTime(2500));
    act(() => jest.advanceTimersByTime(600));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('닫기 버튼에 이름이 있다', () => {
    renderToast('info');
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeInTheDocument();
  });

  it('마우스를 올려 두면 사라지지 않고, 벗어나면 다시 센다. 손가락은 세지 않는다', () => {
    renderToast('info');
    const toast = screen.getByRole('status');
    // jsdom에는 PointerEvent가 없다
    const point = (type: string, pointerType: string) =>
      act(() => void toast.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true }), { pointerType })));
    point('pointerover', 'mouse');
    act(() => jest.advanceTimersByTime(10_000));
    act(() => jest.advanceTimersByTime(600));
    expect(toast).toBeInTheDocument();
    point('pointerout', 'mouse');
    point('pointerover', 'touch');
    act(() => jest.advanceTimersByTime(2500));
    act(() => jest.advanceTimersByTime(600));
    expect(toast).not.toBeInTheDocument();
  });

  it('Ctrl+Z로 되돌린다. 글을 치는 중이거나 되돌리기가 아닌 버튼이면 건드리지 않는다', () => {
    const undo = jest.fn();
    const shortcut = jest.fn();
    render(
      <ToastProvider>
        <input aria-label="내용" />
        <Trigger message="추가했습니다" type="success" onAction={shortcut} isShortcut />
        <Trigger message="삭제했습니다" type="info" onAction={undo} />
        <ToastContainer />
      </ToastProvider>
    );
    const [add, remove] = screen.getAllByText('show');
    fireEvent.click(add);
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(shortcut).not.toHaveBeenCalled();
    fireEvent.click(remove);
    fireEvent.keyDown(screen.getByLabelText('내용'), { key: 'z', ctrlKey: true });
    expect(undo).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('행동 버튼(되돌리기)이 있으면 누를 수 있고, 읽고 누를 시간만큼 더 오래 남는다', () => {
    const onAction = jest.fn();
    render(
      <ToastProvider>
        <Trigger message="내역을 삭제했습니다" type="info" onAction={onAction} />
        <ToastContainer />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText('show'));

    act(() => jest.advanceTimersByTime(4000));
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

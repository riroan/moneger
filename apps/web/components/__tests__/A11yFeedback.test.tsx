import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider, useToast, type ToastType } from '@/contexts/ToastContext';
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

function Trigger({ message, type, onAction }: { message: string; type: ToastType; onAction?: () => void }) {
  const { showToast } = useToast();
  return (
    <button onClick={() => showToast(message, type, onAction ? { action: { label: '되돌리기', onClick: onAction } } : undefined)}>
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

    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('정보형은 3초 안에 사라진다', () => {
    renderToast('info');
    act(() => jest.advanceTimersByTime(3200));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('닫기 버튼에 이름이 있다', () => {
    renderToast('info');
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeInTheDocument();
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

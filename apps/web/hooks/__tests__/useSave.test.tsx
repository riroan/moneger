import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/contexts/ToastContext';
import { ToastContainer } from '@/components/Toast';
import { useSave } from '../useSave';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    {children}
    <ToastContainer />
  </ToastProvider>
);
const FAILED = '예산을 저장하지 못했습니다';
const reject = (reason: string) => () => Promise.reject(new Error(reason));

describe('useSave', () => {
  it('실패한 이유를 창에 남기고, 다시 저장하면 지운다', async () => {
    const { result } = renderHook(() => useSave(), { wrapper });
    await act(async () => { expect(await result.current.save(reject('이미 존재하는 카테고리입니다'), FAILED)).toBe(false); });
    expect(result.current).toMatchObject({ error: '이미 존재하는 카테고리입니다', isSaving: false });
    expect(screen.queryByText('이미 존재하는 카테고리입니다')).toBeNull();

    await act(async () => { expect(await result.current.save(async () => {}, FAILED)).toBe(true); });
    expect(result.current.error).toBe('');
  });

  it('서버의 영어 원문은 보이지 않는다', async () => {
    const { result } = renderHook(() => useSave(), { wrapper });
    await act(async () => { await result.current.save(reject('Internal server error'), FAILED); });
    expect(result.current.error).toBe(FAILED);
  });

  it('기다리다 창을 닫았으면 알림으로 알린다', async () => {
    let fail = () => {};
    const Sheet = () => {
      const { save } = useSave();
      return <button onClick={() => void save(() => new Promise((_, no) => { fail = () => no(new Error('')); }), FAILED)}>저장</button>;
    };
    const { rerender } = render(<Sheet />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    rerender(<p>닫힘</p>);
    await act(async () => fail());
    expect(screen.getByText(FAILED)).toBeInTheDocument();
  });

  it('됐으면 제 창을 닫고, 기다리다 닫은 창은 그 사이 새로 연 창을 닫지 않는다', async () => {
    const onClose = jest.fn();
    let finish = () => {};
    const run = () => new Promise<void>((done) => { finish = done; });
    const { result, unmount } = renderHook(() => useSave(onClose), { wrapper });

    await act(async () => { await result.current.save(async () => {}, FAILED); });
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => void result.current.save(run, FAILED));
    unmount();
    await act(async () => finish());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('추가했으면 창을 닫고 한 줄로 알린다. 하지 못했으면 알리지 않는다', async () => {
    const { result } = renderHook(() => useSave(), { wrapper });
    await act(async () => { await result.current.save(reject(''), FAILED, '대출을 추가했습니다'); });
    expect(screen.queryByText('대출을 추가했습니다')).toBeNull();
    await act(async () => { await result.current.save(async () => {}, FAILED, '대출을 추가했습니다'); });
    expect(screen.getByText('대출을 추가했습니다')).toBeInTheDocument();
  });
});

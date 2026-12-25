import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastContainer } from '@/components/Toast';
import { ToastProvider } from '@/contexts/ToastContext';
import { useMutate } from '../useMutate';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    {children}
    <ToastContainer />
  </ToastProvider>
);
const pause = { failure: '고정비 상태를 바꾸지 못했습니다', done: '고정비를 일시정지했습니다' };

describe('useMutate', () => {
  it('새로 받을 때까지 그 주소를 기다리는 중으로 두고, 됐다고 알린다', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    let finish = () => {};
    const reload = jest.fn(() => new Promise<void>((done) => { finish = done; }));
    const { result } = renderHook(() => useMutate(), { wrapper });

    await act(async () => void result.current.mutate('/api/recurring/r1', 'PUT', { isActive: false }, { ...pause, reload }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe('/api/recurring/r1');
    expect(screen.getByText('고정비를 일시정지했습니다')).toBeInTheDocument();

    await act(async () => finish());
    expect(result.current.pending).toBeNull();
  });

  it('거절되면 이유를 알리고 버튼을 푼다', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'Internal server error' }) });
    const reload = jest.fn();
    const { result } = renderHook(() => useMutate(), { wrapper });
    await act(async () => { await result.current.mutate('/api/recurring/r1', 'PUT', {}, { ...pause, reload }); });
    expect(screen.getByText('고정비 상태를 바꾸지 못했습니다')).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });
});

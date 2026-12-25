import { act, render, screen } from '@testing-library/react';
import { ToastContainer } from '@/components/Toast';
import { ToastProvider } from '@/contexts/ToastContext';
import { SIGNED_OUT_ERROR } from '@/lib/client/error-text';
import { reportSignedOut } from '@/lib/client/signed-out';
import { useAuthStore } from '@/stores';
import { useSignedOutNotice } from '../useSignedOutNotice';

function Screen({ children }: { children?: React.ReactNode }) {
  useSignedOutNotice();
  return <>{children}</>;
}

const show = (children?: React.ReactNode) => render(<ToastProvider><Screen>{children}</Screen><ToastContainer /></ToastProvider>);
const refuse = () => act(async () => reportSignedOut({ status: 401 } as Response));

describe('useSignedOutNotice', () => {
  const fetchSession = jest.fn();
  beforeEach(() => {
    fetchSession.mockReset();
    useAuthStore.setState({ fetchSession });
  });

  it('정말 풀렸으면 이유를 한 번 알린다', async () => {
    fetchSession.mockResolvedValue(false);
    show();
    await refuse();
    expect(fetchSession).toHaveBeenCalledWith({ force: true });
    expect(screen.getAllByText(SIGNED_OUT_ERROR)).toHaveLength(1);
  });

  it('아직 로그인돼 있으면 알리지 않는다', async () => {
    fetchSession.mockResolvedValue(true);
    show();
    await refuse();
    expect(screen.queryByText(SIGNED_OUT_ERROR)).toBeNull();
  });

  it('창에 적던 것이 있으면 내보내지 않는다', async () => {
    show(<div role="dialog" />);
    await refuse();
    expect(fetchSession).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import ConnectBrokerSheet from '../ConnectBrokerSheet';

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;

describe('ConnectBrokerSheet', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  const fill = () => {
    fireEvent.change(screen.getByLabelText(/앱 키/), { target: { value: 'key' } });
    fireEvent.change(screen.getByLabelText(/앱 시크릿/), { target: { value: 'secret' } });
    fireEvent.change(screen.getByLabelText('계좌번호'), { target: { value: '12345678-01' } });
  };

  it('키를 다 적어야 저장할 수 있고, 저장하면 새 연결을 알려준다', async () => {
    const onSaved = jest.fn();
    const onClose = jest.fn();
    fetchMock.mockResolvedValue(reply(201, { success: true, data: { id: 'c1' } }));
    render(<ConnectBrokerSheet brokers={['KIS']} onClose={onClose} onSaved={onSaved} />, { wrapper: ToastProvider });

    // 빈 칸이면 보내지 않고, 어느 칸인지 말한다
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(screen.getAllByRole('alert').map((el) => el.textContent)).toEqual(['앱 키를 입력해주세요', '앱 시크릿을 입력해주세요', '계좌번호를 입력해주세요']);
    fireEvent.click(screen.getByRole('button', { name: '연결 테스트' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fill();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('c1'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/brokerage/connections');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      broker: 'KIS',
      label: null,
      credentials: { appKey: 'key', appSecret: 'secret', accountNo: '12345678-01', paper: false },
    });
  });

  it('실패하면 이유를 보이고 적은 것을 남긴다', async () => {
    const onSaved = jest.fn();
    fetchMock.mockResolvedValue(reply(400, { error: '증권사 키가 올바르지 않습니다' }));
    render(<ConnectBrokerSheet brokers={['KIS']} onClose={jest.fn()} onSaved={onSaved} />, { wrapper: ToastProvider });
    fill();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('증권사 키가 올바르지 않습니다')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/앱 키/)).toHaveValue('key');
  });

  it('확인한 뒤 키를 고치면 확인 결과를 지운다', async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true }));
    render(<ConnectBrokerSheet brokers={['KIS']} onClose={jest.fn()} onSaved={jest.fn()} />, { wrapper: ToastProvider });
    fill();
    fireEvent.click(screen.getByRole('button', { name: '연결 테스트' }));
    expect(await screen.findByText(/연결을 확인했습니다/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/앱 키/), { target: { value: 'key2' } });
    expect(screen.queryByText(/연결을 확인했습니다/)).not.toBeInTheDocument();
  });
});

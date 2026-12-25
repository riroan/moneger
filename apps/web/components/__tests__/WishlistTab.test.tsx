import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastContainer } from '@/components/Toast';
import { ToastProvider } from '@/contexts/ToastContext';
import WishlistItemSheet from '@/components/wishlist/WishlistItemSheet';
import WishlistTab from '@/components/wishlist/WishlistTab';
import { useModalStore } from '@/stores';
import { clearApiCache } from '@/lib/client/api';

const item = (id: string, name: string, amount: number, readyAt: string) => ({ id, name, amount, note: null, readyAt });

function respond(hasDailyBalance: boolean) {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: () =>
      Promise.resolve({
        success: true,
        data: {
          items: [
            item('1', '러닝화', 159000, '2020-01-01T15:00:00.000Z'),
            item('2', '아이패드', 3890000, '2020-01-01T15:00:00.000Z'),
            item('3', '의자', 9000000, '2999-01-01T15:00:00.000Z'),
          ],
          baseline: { balance: 1253000, remainingTotal: 0, disposableAmount: 1253000, hasDailyBalance },
          stats: { skippedTotal: 0, boughtTotal: 0, buyRate: null },
        },
      }),
  });
}

describe('위시리스트 줄의 안내', () => {
  beforeEach(() => clearApiCache());

  it('고민이 끝나도 가용액보다 비싸면 모자란 금액을 보인다', async () => {
    respond(true);
    render(<WishlistTab />);
    expect(await screen.findByText('₩2,637,000 부족')).toBeInTheDocument();
    expect(screen.getAllByText('지금 살 수 있음')).toHaveLength(1);
    expect(screen.getByText(/일 더 고민$/)).toBeInTheDocument();
  });

  it('고르기 전에는 남은 돈만, 고르면 뺀 금액을 보인다', async () => {
    respond(true);
    render(<WishlistTab />);
    expect(await screen.findByText('고정비 빼고 남은 돈')).toBeInTheDocument();
    expect(screen.queryByText(/선택 0건/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /러닝화/ }));
    expect(screen.getByText('구매 후 예상 잔액')).toBeInTheDocument();
    expect(screen.getByText('₩1,094,000')).toBeInTheDocument();
    expect(screen.getByText('고른 1건 ₩159,000을 뺐습니다')).toBeInTheDocument();
  });

  it('가용액을 모를 때는 부족하다고 하지 않는다', async () => {
    respond(false);
    render(<WishlistTab />);
    expect(await screen.findAllByText('지금 살 수 있음')).toHaveLength(2);
    expect(screen.queryByText(/부족$/)).toBeNull();
  });
});

describe("위시리스트 '구매 완료'", () => {
  const open = () => {
    (global.fetch as jest.Mock).mockReset().mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: {} }) });
    render(
      <ToastProvider>
        <WishlistItemSheet item={item('1', '러닝화', 159000, '2020-01-01T15:00:00.000Z')} onClose={jest.fn()} onEdit={jest.fn()} onDone={jest.fn()} />
        <ToastContainer />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: '구매 완료' }));
  };

  // 잘못 누르면 되돌릴 길이 없었다
  it('누르자마자 정리하지 않고 지출로도 적을지 묻는다', () => {
    open();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('지출로도 기록할까요?');
  });

  it('기록하지 않으면 되돌릴 수 있다', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: '기록 안 함' }));
    expect(await screen.findByRole('button', { name: '되돌리기' })).toBeInTheDocument();
  });

  it('기록하면 이름과 금액을 채운 내역 추가가 열린다', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: '지출로 기록' }));
    await waitFor(() => expect(useModalStore.getState().preset).toMatchObject({ description: '러닝화', amount: 159000, wishlistItemId: '1' }));
    // 적지 않고 닫을 수도 있다 — 정리는 적은 뒤에
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

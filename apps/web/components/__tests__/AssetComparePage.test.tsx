import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AssetComparePage from '../assets/AssetComparePage';
import { clearApiCache } from '@/lib/client/api';
import { OFFLINE_ERROR } from '@/lib/client/error-text';

const replace = jest.fn();
let query = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(query),
  usePathname: () => '/assets/compare',
}));

const months = { success: true, data: { months: ['2026-10', '2026-11', '2026-12'] } };
const answer = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 400, json: async () => body });

async function open(search: string, compare: () => Promise<unknown>) {
  query = search;
  global.fetch = jest.fn((url: string) => (url.endsWith('/months') ? answer(months) : compare())) as jest.Mock;
  await act(async () => {
    render(<AssetComparePage />);
  });
}

describe('AssetComparePage', () => {
  beforeEach(() => {
    clearApiCache();
    replace.mockClear();
  });

  it('주소에 달이 없으면 저장된 마지막 두 달로 채운다', async () => {
    await open('', () => answer(null));
    expect(replace).toHaveBeenCalledWith('/assets/compare?from=2026-11&to=2026-12');
  });

  it('기록이 없는 달이면 다시 시도가 아니라 되돌아갈 길을 준다', async () => {
    await open('from=2025-01&to=2026-12', () => answer({ success: false, error: '아직 월간 기록이 저장되지 않은 달입니다' }, false));
    expect(screen.getByText('2025년 1월 기록이 없습니다')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '최근 두 달로 보기' }));
    expect(replace).toHaveBeenCalledWith('/assets/compare?from=2026-11&to=2026-12');
  });

  it.each(['from=2026-12&to=2026-12', 'from=abc&to=2026-12'])('비교할 수 없는 주소: %s', async (search) => {
    await open(search, () => answer({ success: false, error: 'invalid month' }, false));
    expect(screen.getByText('이 두 달은 비교할 수 없습니다')).toBeInTheDocument();
  });

  const side = (month: string, totalAssetKrw: number, liabilityKrw: number) => ({ month, totalAssetKrw, cashKrw: totalAssetKrw, investmentKrw: 0, savingsKrw: 0, otherKrw: 0, liabilityKrw, stored: true });
  const compared = (fromDebt: number, toDebt: number) => () =>
    answer({
      success: true,
      data: {
        from: side('2026-11', 10_000_000, fromDebt),
        to: side('2026-12', 7_000_000, toDebt),
        totalDeltaKrw: -3_000_000,
        buckets: { cash: { fromKrw: 10_000_000, toKrw: 7_000_000, deltaKrw: -3_000_000 }, investment: zero, savings: zero, other: zero },
        rankings: { otherItems: [], investmentAccounts: [] },
        flows: { income: [], expense: [], savings: [], throughDay: null },
      },
    });
  const zero = { fromKrw: 0, toKrw: 0, deltaKrw: 0 };

  it('원금을 갚은 달은 총자산이 줄어도 순자산은 그대로라고 보여준다', async () => {
    await open('from=2026-11&to=2026-12', compared(5_000_000, 2_000_000));
    const rows = screen.getByRole('heading', { name: '부채와 순자산' }).closest('section')!;
    const [debt, net] = rows.querySelectorAll('li');
    expect(debt).toHaveTextContent(`부채${formatSignedCurrency(3_000_000)}`);
    expect(debt).toHaveTextContent(`${formatCurrency(-5_000_000)} → ${formatCurrency(-2_000_000)}`);
    expect(net).toHaveTextContent('순자산그대로');
  });

  it('대출이 없으면 부채 묶음을 내지 않는다', async () => {
    await open('from=2026-11&to=2026-12', compared(0, 0));
    expect(screen.getByRole('heading', { name: '자산 종류' })).toBeInTheDocument();
    expect(screen.queryByText('부채와 순자산')).toBeNull();
  });

  it('인터넷이 끊겨 못 받았으면 이유를 말하고 다시 시도하게 한다', async () => {
    await open('from=2026-11&to=2026-12', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(screen.getByText(OFFLINE_ERROR)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });
});

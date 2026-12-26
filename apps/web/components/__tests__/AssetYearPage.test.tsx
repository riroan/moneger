import { render, screen } from '@testing-library/react';
import AssetYearPage from '@/components/assets/AssetYearPage';
import { clearApiCache } from '@/lib/client/api';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/assets/year' }));
const mockDelta = jest.fn();
jest.mock('@/components/charts', () => ({ AssetDeltaChart: (props: { data: unknown }) => (mockDelta(props.data), null) }));

/** 앞 해 12월부터의 총자산 */
const open = (totals: number[]) => {
  const snapshots = totals.map((totalAssetKrw, i) => ({
    month: i === 0 ? '2026-12' : `2027-${String(i).padStart(2, '0')}`,
    totalAssetKrw,
    monthlyIncomeKrw: 0,
    monthlyExpenseKrw: 0,
    monthlySavingsKrw: 0,
  }));
  (global.fetch as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: url.includes('oldest-date') ? { year: 2026 } : { snapshots } }) })
  );
  render(<AssetYearPage userId="u1" />);
};

describe('연간 자산', () => {
  beforeEach(() => {
    clearApiCache();
    mockDelta.mockClear();
    jest.useFakeTimers({ now: new Date('2027-03-10T03:00:00Z'), advanceTimers: true });
  });
  afterEach(() => jest.useRealTimers());

  it('앞 해 12월과 견줘 1월에 는 돈도 한 해 증감에 넣는다', async () => {
    open([1_000_000, 1_300_000, 1_200_000, 1_500_000]);
    expect(await screen.findByText('2026년 12월보다')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/assets/monthly-report?month=2027-03&range=4', expect.anything());
    expect(screen.getByText('+50%')).toBeInTheDocument();
    // 앞 해 12월은 이 해의 달이 아니라 최저는 따로 적는다
    expect(screen.getByText('최저 2월')).toBeInTheDocument();
    expect(mockDelta).toHaveBeenLastCalledWith([
      { label: '1월', delta: 300_000 },
      { label: '2월', delta: -100_000 },
      { label: '3월', delta: 300_000 },
    ]);
  });

  it('앞 해에 자산이 없으면 기록을 시작한 달부터 견준다', async () => {
    open([0, 0, 1_000_000, 1_100_000]);
    expect(await screen.findByText('2월보다')).toBeInTheDocument();
    // 시작한 달이 최저, 이번 달이 최고 — 같은 금액을 두 줄로 적지 않는다
    expect(screen.getByText(/^기록 시작\s· 최저$/)).toBeInTheDocument();
    expect(screen.getByText('최고')).toBeInTheDocument();
    expect(screen.queryByText(/최고 \d+월|최저 \d+월/)).not.toBeInTheDocument();
    expect(mockDelta).toHaveBeenLastCalledWith([{ label: '3월', delta: 100_000 }]);
  });

  it('1월에는 견줄 달이 하나뿐이라 최고·최저와 가장 많이 늘어난 달을 말하지 않는다', async () => {
    jest.setSystemTime(new Date('2027-01-10T03:00:00Z'));
    open([1_000_000, 1_300_000]);
    expect(await screen.findByText('2026년 12월보다')).toBeInTheDocument();
    expect(screen.getByText('월별 자산 증감')).toBeInTheDocument();
    expect(screen.queryByText(/최고|최저|가장 많이/)).not.toBeInTheDocument();
  });
});

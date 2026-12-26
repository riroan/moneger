import { act, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import AddRecurringModal from '@/components/recurring/AddRecurringModal';
import type { MonthlyPick } from '@/lib/services/monthly-pick.service';

const pick = (partial: Partial<MonthlyPick>): MonthlyPick => ({
  description: '넷플릭스', amount: 17000, categoryId: 'c1', categoryColor: null, dayOfMonth: 5, isPaidThisMonth: false, ...partial,
});

const open = (picks: MonthlyPick[]) =>
  render(
    <ToastProvider>
      <AddRecurringModal picks={picks} onClose={jest.fn()} onSave={jest.fn().mockResolvedValue(undefined)} />
    </ToastProvider>
  );
const save = async () => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: '추가' })));
  const [, init] = (global.fetch as jest.Mock).mock.calls.find(([url]) => url === '/api/recurring')!;
  return JSON.parse(init.body);
};

describe('고정비 추가의 매달 적은 내역', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'queueMicrotask'] }).setSystemTime(new Date('2026-12-26T03:00:00Z'));
    (global.fetch as jest.Mock).mockReset().mockResolvedValue({ ok: true, status: 201, json: () => Promise.resolve({ success: true, data: {} }) });
  });
  afterEach(() => jest.useRealTimers());

  it('누르면 이름·금액·지출일을 채우고, 이번 달 것을 이미 적었으면 다음 달부터 적는다', async () => {
    open([pick({ isPaidThisMonth: true })]);
    const chip = screen.getByRole('button', { name: /넷플릭스/ });
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('이름')).toHaveValue('넷플릭스');
    expect(screen.getByLabelText('금액')).toHaveValue('17,000');
    expect(screen.getByText('이번 달 것은 이미 적어 1월 5일부터 적습니다')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: '이번 달 것도 적기' })).not.toBeInTheDocument();
    expect(await save()).toMatchObject({ description: '넷플릭스', amount: 17000, dayOfMonth: 5, startNextMonth: true, includeThisMonth: false });
  });

  it('채운 뒤 이름만 다듬어도 이번 달 것은 이미 적은 것이고, 다른 지출로 고쳐 쓰면 아니다', async () => {
    open([pick({ isPaidThisMonth: true })]);
    fireEvent.click(screen.getByRole('button', { name: /넷플릭스/ }));
    const name = screen.getByLabelText('이름');
    fireEvent.change(name, { target: { value: '월세' } });
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '500000' } });
    expect(screen.queryByText(/이미 적어/)).not.toBeInTheDocument();
    fireEvent.change(name, { target: { value: '넷플릭스 프리미엄' } });
    // 이름만 겹친다. 금액도 날짜도 다르면 28일 것은 아직 안 적었다
    fireEvent.change(screen.getByLabelText('지출일'), { target: { value: '28' } });
    expect(screen.queryByText(/이미 적어/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('지출일'), { target: { value: '5' } });
    expect(await save()).toMatchObject({ description: '넷플릭스 프리미엄', startNextMonth: true });
  });

  it('이름이 같고 카테고리가 다르면 누른 것을 따른다', async () => {
    open([pick({ description: '보험' }), pick({ description: '보험', categoryId: 'c2', amount: 30000, isPaidThisMonth: true })]);
    const chip = screen.getAllByRole('button', { name: /보험/ })[1];
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(await save()).toMatchObject({ amount: 30000, startNextMonth: true });
  });

  it('이번 달 것을 아직 안 적었으면 지금 적을지 고른다', async () => {
    open([pick({})]);
    fireEvent.click(screen.getByRole('button', { name: /넷플릭스/ }));
    fireEvent.click(screen.getByRole('switch', { name: '이번 달 것도 적기' }));
    expect(await save()).toMatchObject({ startNextMonth: false, includeThisMonth: true });
  });

  it('후보가 없으면 줄이 없다', () => {
    open([]);
    expect(screen.queryByText('매달 적은 내역')).not.toBeInTheDocument();
  });
});

import { postOnce, saveItem } from '../post-once';

const fetchMock = () => global.fetch as jest.Mock;
const sentIds = () => fetchMock().mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
const answer = (status: number) => ({ status, ok: status < 400 });
const coffee = { amount: 4500, description: '커피' };

describe('postOnce', () => {
  let n = 0;
  beforeEach(() => {
    fetchMock().mockReset();
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: () => `id-${++n}`, configurable: true });
    jest.useFakeTimers({ now: new Date('2026-12-24T03:00:00Z') });
  });
  afterEach(() => jest.useRealTimers());

  it('답을 못 받은 뒤 같은 내용을 다시 보내면 같은 번호, 적힌 뒤에는 새 번호', async () => {
    fetchMock().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(answer(201));
    await expect(postOnce('/api/transactions', coffee)).rejects.toThrow();
    await postOnce('/api/transactions', coffee);
    await postOnce('/api/transactions', coffee);
    const [lost, retry, next] = sentIds();
    expect(retry).toBe(lost);
    expect(next).not.toBe(lost);
  });

  it('중간 서버가 502로 답해도 같은 번호로 다시 보낸다', async () => {
    fetchMock().mockResolvedValueOnce(answer(502)).mockResolvedValue(answer(201));
    await postOnce('/api/transactions', coffee);
    await postOnce('/api/transactions', coffee);
    expect(sentIds()[1]).toBe(sentIds()[0]);
  });

  it('내용을 고쳤거나 5분이 지났으면 새 번호', async () => {
    fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));
    await postOnce('/api/transactions', coffee).catch(() => {});
    await postOnce('/api/transactions', { ...coffee, amount: 5000 }).catch(() => {});
    jest.advanceTimersByTime(5 * 60_000 + 1);
    await postOnce('/api/transactions', { ...coffee, amount: 5000 }).catch(() => {});
    expect(new Set(sentIds()).size).toBe(3);
  });

  it('추가와 수정을 같이 쓰는 창: 추가에는 번호를 붙이고 수정은 그 항목을 고친다', async () => {
    fetchMock().mockResolvedValue(answer(200));
    await saveItem('/api/loans', undefined, { name: '전세' });
    expect(sentIds()[0]).toBeTruthy();
    await saveItem('/api/loans', 'loan-1', { name: '전세' });
    expect(fetchMock()).toHaveBeenLastCalledWith('/api/loans/loan-1', expect.objectContaining({ method: 'PATCH', body: '{"name":"전세"}' }));
  });
});

import { postOnce } from '../post-once';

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
});

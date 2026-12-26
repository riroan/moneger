import { postOnce, saveItem, send } from '../post-once';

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

  it('추가와 수정을 같이 쓰는 창: 추가에는 번호를 붙이고 수정은 바꾼 값만 보낸다', async () => {
    fetchMock().mockResolvedValue(answer(200));
    await saveItem('/api/loans', null, { name: '전세' });
    expect(sentIds()[0]).toBeTruthy();
    await saveItem('/api/loans', { id: 'loan-1', name: '월세', balance: 100, note: null }, { name: '전세', balance: 100, note: '' });
    expect(fetchMock()).toHaveBeenLastCalledWith('/api/loans/loan-1', expect.objectContaining({ method: 'PATCH', body: '{"name":"전세"}' }));
  });

  it('고친 값을 보내다 답이 끊겼으면, 처음 값으로 되돌려 놓아도 다시 보낸다', async () => {
    const sent = () => JSON.parse(fetchMock().mock.calls.at(-1)[1].body);
    const before = { id: 'loan-1', name: '전세', balance: 17000 };
    fetchMock().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(answer(200));
    await saveItem('/api/loans', before, { name: '전세', balance: 20000 }).catch(() => {});
    await saveItem('/api/loans', before, { name: '전세', balance: 17000 });
    expect(sent()).toEqual({ balance: 17000 });
    await saveItem('/api/loans', before, { name: '전세', balance: 17000 });
    expect(sent()).toEqual({});
  });

  it('답이 끊긴 칸은 그 항목에만 남고, 거절된 저장으로는 지워지지 않는다', async () => {
    const sent = () => JSON.parse(fetchMock().mock.calls.at(-1)[1].body);
    const before = { id: 'loan-2', name: '전세', balance: 17000 };
    fetchMock().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(answer(200));
    await saveItem('/api/loans', before, { name: '전세', balance: 20000 }).catch(() => {});
    // 다른 대출의 이름만 바꿨다 — 잔금까지 보내면 휴대폰에서 고친 값을 옛 값으로 되돌린다
    await saveItem('/api/loans', { ...before, id: 'loan-3' }, { name: '월세', balance: 17000 });
    expect(sent()).toEqual({ name: '월세' });
    fetchMock().mockResolvedValueOnce(answer(400));
    await saveItem('/api/loans', before, { name: '', balance: 17000 });
    await saveItem('/api/loans', before, { name: '전세', balance: 17000 });
    expect(sent()).toEqual({ balance: 17000 });
  });

  it('저장한 것만 다른 탭에 알린다 — 어느 방법으로 보냈든', async () => {
    const told = () => localStorage.getItem('moneger.changedAt') !== null;
    for (const [status, expected] of [[400, false], [200, true]] as const) {
      fetchMock().mockResolvedValue(answer(status));
      for (const save of [
        () => postOnce('/api/transactions', coffee),
        () => saveItem('/api/loans', { id: 'loan-1' }, { name: '전세' }),
        () => send('/api/recurring/r-1', 'PUT', { amount: 1 }),
        () => send('/api/wishlist/w-1', 'DELETE'),
      ]) {
        localStorage.clear();
        await save();
        expect(told()).toBe(expected);
      }
    }
  });

  it('보낼 내용이 없으면 본문을 붙이지 않는다', async () => {
    fetchMock().mockResolvedValue(answer(200));
    await send('/api/wishlist/w-1', 'DELETE');
    expect(fetchMock().mock.calls[0][1]).toEqual({ method: 'DELETE', signal: expect.anything() });
  });
});

import { hasSlowLoad, onSlowLoad, watchSlow } from '../slow-load';

describe('watchSlow', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const pending = () => {
    let finish!: (value: string) => void;
    const request = new Promise<string>((resolve) => (finish = resolve));
    return { request, finish };
  };

  it('6초가 지나도 답이 없는 동안만 느리다고 알린다', async () => {
    const notify = jest.fn();
    const off = onSlowLoad(notify);
    const { request, finish } = pending();
    const watched = watchSlow('/api/groups', request);

    jest.advanceTimersByTime(5_900);
    expect(hasSlowLoad()).toBe(false);
    jest.advanceTimersByTime(200);
    expect(hasSlowLoad()).toBe(true);

    finish('답');
    await expect(watched).resolves.toBe('답');
    expect(hasSlowLoad()).toBe(false);
    expect(notify).toHaveBeenCalledTimes(2);
    off();
  });

  it('실패해도 안내를 거둔다', async () => {
    let fail!: (error: Error) => void;
    const watched = watchSlow('/api/groups', new Promise((_, reject) => (fail = reject)));
    jest.advanceTimersByTime(7_000);
    fail(new Error('끊김'));
    await expect(watched).rejects.toThrow('끊김');
    expect(hasSlowLoad()).toBe(false);
  });

  it('증권사·AI의 답을 기다리는 요청은 느려도 신호 탓으로 말하지 않는다', async () => {
    const { request, finish } = pending();
    const watched = watchSlow('/api/brokerage/overview', request);
    jest.advanceTimersByTime(10_000);
    expect(hasSlowLoad()).toBe(false);
    finish('');
    await watched;
  });
});

import { brokersBehind, syncFailure } from '../broker-name';

describe('syncFailure', () => {
  it.each(['auth', 'rate_limit', 'network', 'upstream', 'parse', 'sync failed', null])('%s: 내부 코드 대신 할 일을 말한다', (reason) => {
    const { what, todo } = syncFailure(reason);
    expect(todo).toMatch(/해주세요$/);
    expect(what + todo).not.toMatch(/[a-z]/i);
  });

  it('한 번도 못 받아온 연결은 계좌를 의심하게 한다', () => {
    expect(syncFailure('upstream', true).todo).toContain('계좌 정보를 확인');
    expect(syncFailure('upstream').todo).toBe('잠시 뒤 다시 동기화해주세요');
    expect(syncFailure('network', true).todo).toBe('잠시 뒤 다시 동기화해주세요');
  });

  it('키 문제는 새 키를 입력하라고 안내한다', () => {
    expect(syncFailure('auth').todo).toContain('새 키를 입력');
  });
});

describe('brokersBehind', () => {
  const conn = (broker: string, asOf: string | null, status = 'ACTIVE') => ({ broker, status, accounts: asOf ? [{ asOf }] : [] });

  it('며칠 끊긴 곳은 언제 값인지 말한다', () => {
    expect(brokersBehind([conn('TOSS', '2026-12-22T00:00:00Z'), conn('KIS', '2026-12-17T00:00:00Z', 'ERROR')])).toEqual([
      { name: '한국투자증권', day: '12월 17일', failed: true },
    ]);
  });

  it('같은 날 값이면 못 한 것만, 모두 멀쩡하면 아무 말도 없다', () => {
    expect(brokersBehind([conn('TOSS', '2026-12-22T00:00:00Z'), conn('KIS', '2026-12-22T01:00:00Z', 'ERROR')])).toEqual([
      { name: '한국투자증권', day: null, failed: true },
    ]);
    expect(brokersBehind([conn('TOSS', '2026-12-22T00:00:00Z'), conn('KIS', '2026-12-22T01:00:00Z')])).toEqual([]);
  });

  it('한 번도 못 받아온 곳에 날짜를 지어내지 않는다', () => {
    expect(brokersBehind([conn('TOSS', '2026-12-22T00:00:00Z'), conn('KIS', null)])).toEqual([]);
    expect(brokersBehind([conn('KIS', null, 'ERROR')])).toEqual([{ name: '한국투자증권', day: null, failed: true }]);
    expect(brokersBehind([])).toEqual([]);
  });
});

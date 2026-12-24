import { syncFailure } from '../broker-name';

describe('syncFailure', () => {
  it.each(['auth', 'rate_limit', 'network', 'upstream', 'parse', 'sync failed', null])('%s: 내부 코드 대신 할 일을 말한다', (reason) => {
    const { what, todo } = syncFailure(reason);
    expect(todo).toMatch(/해주세요$/);
    expect(what + todo).not.toMatch(/[a-z]/i);
  });

  it('키 문제는 새 키로 연결하라고 안내한다', () => {
    expect(syncFailure('auth').todo).toContain('새 키로 연결');
  });
});

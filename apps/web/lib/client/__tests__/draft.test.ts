import { saveDraft, takeDraft } from '../draft';

const draft = { type: 'EXPENSE' as const, amount: '4,500', description: '커피', categoryId: 'c1', groupId: '', date: '2026-12-24' };
const MIN = 60_000;

describe('적다 만 내역', () => {
  beforeEach(() => localStorage.clear());

  it('한 번 꺼내면 기기에서 지워진다', () => {
    saveDraft('u1', draft, 0);
    expect(takeDraft('u1', 5 * MIN)).toEqual(draft);
    expect(localStorage.length).toBe(0);
    expect(takeDraft('u1', 5 * MIN)).toBeNull();
  });

  it('30분이 지났거나 다른 사람 것이면 버린다', () => {
    saveDraft('u1', draft, 0);
    expect(takeDraft('u1', 31 * MIN)).toBeNull();
    saveDraft('u1', draft, 0);
    expect(takeDraft('u2', MIN)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('망가진 값이어도 그냥 넘어간다', () => {
    localStorage.setItem('moneger.draft', '{');
    expect(takeDraft('u1')).toBeNull();
  });
});

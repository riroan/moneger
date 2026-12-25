import { lineTypes } from '../line-style';

describe('lineTypes', () => {
  it('색이 서로 다르면 모두 실선이다', () => {
    expect(lineTypes(['#EF4444', '#FBBF24', '#14B8A6'])).toEqual(['line', 'line', 'line']);
  });

  it('비슷한 색은 파선, 그다음은 점선으로 가른다', () => {
    expect(lineTypes(['#EF4444', '#3B82F6', '#DC2626', '#ef4444'])).toEqual(['line', 'line', 'dashed', 'dotted']);
  });

  it('CSS 변수처럼 잴 수 없는 색은 같은 글자일 때만 겹친 것으로 본다', () => {
    expect(lineTypes(['var(--a)', '#EF4444', 'var(--a)'])).toEqual(['line', 'line', 'dashed']);
  });
});

import { COLOR_LIST, colorListWith } from '../constants';

describe('수정 창의 색 목록', () => {
  it.each([
    ['교통비', '#F59E0B', '노랑'],
    ['문화생활', '#8B5CF6', '보라'],
    ['기타지출', '#64748B', '회색'],
  ])('%s의 지금 색이 가장 비슷한 칸에 들어간다', (_name, color, replaced) => {
    const list = colorListWith(color);
    expect(list).toHaveLength(COLOR_LIST.length);
    expect(list[COLOR_LIST.findIndex((c) => c.name === replaced)]).toEqual({ name: '지금 색', value: color });
  });

  it('이미 목록에 있거나 새로 만들 때는 그대로', () => {
    expect(colorListWith('#ef4444')).toBe(COLOR_LIST);
    expect(colorListWith(null)).toBe(COLOR_LIST);
    expect(colorListWith('red')).toBe(COLOR_LIST);
  });
});

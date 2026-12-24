import { desktopNav, isRootTab } from '../nav';

describe('desktopNav', () => {
  it('권한이 있는 화면만 보인다', () => {
    expect(desktopNav('/', []).map((item) => item.label)).toEqual(['홈', '내역']);
    expect(desktopNav('/', ['ASSETS', 'SAVINGS']).map((item) => item.label)).toEqual(['홈', '내역', '저축', '자산']);
  });

  it('하위 화면에서도 상위 메뉴가 켜지고, 홈은 홈에서만 켜진다', () => {
    const active = (path: string) => desktopNav(path, ['ASSETS', 'ANALYTICS']).filter((item) => item.active).map((item) => item.label);
    expect(active('/')).toEqual(['홈']);
    expect(active('/assets/year')).toEqual(['자산']);
    expect(active('/loans')).toEqual(['자산']);
    expect(active('/wishlist')).toEqual([]);
  });
});

describe('isRootTab', () => {
  it('넷째 탭은 요금제에 따라 자산이나 분석이다', () => {
    expect(isRootTab('/assets', ['ASSETS', 'ANALYTICS'])).toBe(true);
    expect(isRootTab('/analytics', ['ASSETS', 'ANALYTICS'])).toBe(false);
    expect(isRootTab('/analytics', ['ANALYTICS'])).toBe(true);
    expect(isRootTab('/assets', ['ANALYTICS'])).toBe(false);
  });
});

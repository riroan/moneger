import { desktopNav } from '../nav';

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

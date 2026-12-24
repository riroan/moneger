import { render, screen, fireEvent } from '@testing-library/react';
import ProfileMenu from '../ProfileMenu';

const push = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/loans' }));
jest.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', toggleTheme: jest.fn() }),
}));
jest.mock('@/components/common', () => ({
  PlanBadge: ({ plan }: { plan: string }) => <span data-testid="plan-badge">{plan}</span>,
}));

const ALL = ['ASSETS', 'ANALYTICS', 'WISHLIST'] as const;

// 이 메뉴는 메인(Header)과 설정 페이지가 같이 쓴다. 설정 페이지가 복사본을 쓰던 때는
// 새 메뉴가 생길 때마다 설정 쪽만 빠졌으므로, 항목 목록을 한 곳에서 고정해 둔다.
describe('ProfileMenu', () => {
  beforeEach(() => push.mockClear());

  const open = () => fireEvent.click(screen.getByRole('button', { name: '프로필 메뉴' }));

  it('모든 기능이 켜져 있으면 메인과 같은 8개 항목을 보여준다', () => {
    render(<ProfileMenu userName="관리자" userEmail="a@b.c" plan="PRO" features={[...ALL]} onLogout={jest.fn()} />);
    open();

    for (const label of ['자산', '월 비교', '분석', '연말 결산', '대출', '위시리스트', '설정', '로그아웃']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByTestId('plan-badge')).toHaveTextContent('PRO');
  });

  it('기능이 없으면 기능 항목은 숨기고 설정·로그아웃만 남긴다', () => {
    render(<ProfileMenu userName="관리자" userEmail="a@b.c" features={[]} onLogout={jest.fn()} />);
    open();

    expect(screen.queryByText('자산')).not.toBeInTheDocument();
    expect(screen.queryByText('대출')).not.toBeInTheDocument();
    expect(screen.queryByTestId('plan-badge')).not.toBeInTheDocument();
    expect(screen.getByText('설정')).toBeInTheDocument();
    expect(screen.getByText('로그아웃')).toBeInTheDocument();
  });

  it('항목을 누르면 해당 경로로 이동하고 메뉴가 닫힌다', () => {
    render(<ProfileMenu userName="관리자" userEmail="a@b.c" features={[...ALL]} onLogout={jest.fn()} />);
    open();
    fireEvent.click(screen.getByText('연말 결산'));

    expect(push).toHaveBeenCalledWith('/analytics/year');
    expect(screen.queryByText('연말 결산')).not.toBeInTheDocument();
  });

  it('로그아웃 항목은 onLogout을 호출한다', () => {
    const onLogout = jest.fn();
    render(<ProfileMenu userName="관리자" userEmail="a@b.c" features={[]} onLogout={onLogout} />);
    open();
    fireEvent.click(screen.getByText('로그아웃'));

    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('이름이 없으면 이메일 첫 글자를 아바타로 쓴다', () => {
    render(<ProfileMenu userName={null} userEmail="zed@b.c" features={[]} onLogout={jest.fn()} />);
    expect(screen.getByRole('button', { name: '프로필 메뉴' })).toHaveTextContent('z');
  });

  it('지금 보는 화면을 표시한다', () => {
    render(<ProfileMenu userName="관리자" userEmail="a@b.c" plan="PRO" features={[...ALL]} onLogout={jest.fn()} />);
    open();
    expect(screen.getByRole('button', { name: '대출' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: '계좌' })).not.toHaveAttribute('aria-current');
  });
});

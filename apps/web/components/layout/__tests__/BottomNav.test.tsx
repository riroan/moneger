import { render, screen, fireEvent, within } from '@testing-library/react';
import BottomNav from '../BottomNav';

let pathname = '/';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => pathname }));
jest.mock('@/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', toggleTheme: jest.fn() }) }));
jest.mock('@/components/common', () => ({ PlanBadge: () => null }));

const props = { onAdd: jest.fn(), onLogout: jest.fn(), userName: '관리자', userEmail: 'a@b.c' };
const nav = () => screen.getByRole('navigation', { name: '주요 화면' });

describe('BottomNav', () => {
  beforeEach(() => {
    pathname = '/';
    jest.clearAllMocks();
  });

  it('지금 화면의 탭을 표시한다', () => {
    pathname = '/transactions';
    render(<BottomNav {...props} features={['ASSETS']} />);
    expect(within(nav()).getByRole('link', { name: '내역' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav()).getByRole('link', { name: '홈' })).not.toHaveAttribute('aria-current');
  });

  it('자산 기능이 없으면 그 자리에 분석을 둔다', () => {
    render(<BottomNav {...props} features={['ANALYTICS']} />);
    expect(within(nav()).queryByRole('link', { name: '자산' })).not.toBeInTheDocument();
    expect(within(nav()).getByRole('link', { name: '분석' })).toHaveAttribute('href', '/analytics');
  });

  it('무료 요금제는 잠긴 분석 대신 예산을 둔다', () => {
    render(<BottomNav {...props} features={[]} />);
    expect(within(nav()).queryByRole('link', { name: '분석' })).not.toBeInTheDocument();
    expect(within(nav()).getByRole('link', { name: '예산' })).toHaveAttribute('href', '/settings?tab=budget');
  });

  it('보고 있는 탭을 다시 누르면 맨 위로 간다', () => {
    const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<BottomNav {...props} />);
    const active = screen.getAllByRole('link').find((link) => link.getAttribute('aria-current') === 'page')!;
    fireEvent.click(active);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    scrollTo.mockRestore();
  });

  it('가운데 +로 내역을 추가한다', () => {
    render(<BottomNav {...props} />);
    fireEvent.click(screen.getByRole('button', { name: '내역 추가' }));
    expect(props.onAdd).toHaveBeenCalledTimes(1);
  });

  it("'전체'는 쓸 수 있는 화면만 보여 주고, 고르면 닫힌다", () => {
    render(<BottomNav {...props} features={['ASSETS', 'RECURRING']} />);
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    const sheet = screen.getByRole('dialog', { name: '전체 메뉴' });
    for (const label of ['내역', '고정비', '자산', '계좌', '대출', '월 비교', '설정']) {
      expect(within(sheet).getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(within(sheet).queryByText('위시리스트')).not.toBeInTheDocument();

    fireEvent.click(within(sheet).getByRole('link', { name: '고정비' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

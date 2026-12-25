import type { IconType } from 'react-icons';
import {
  MdAccountBalanceWallet,
  MdBarChart,
  MdChecklist,
  MdCompareArrows,
  MdCreditCard,
  MdEmojiEvents,
  MdEventRepeat,
  MdFolder,
  MdOutlineDonutLarge,
  MdOutlineAccountBalance,
  MdReceiptLong,
  MdSavings,
  MdShowChart,
} from 'react-icons/md';
import type { Feature } from '@/lib/entitlements';

const BUDGET_HREF = '/settings?tab=budget';

export interface NavItem {
  href: string;
  label: string;
  icon: IconType;
  feature?: Feature;
}

/**
 * 앱의 모든 화면 목록 — 모바일 '전체' 시트와 데스크톱 프로필 메뉴가 같이 쓴다.
 * 화면을 새로 만들면 여기 한 곳에만 더한다(전에는 메뉴에 없는 화면이 넷이었다: 내역·저축·고정비·그룹).
 */
export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: '쓰고 모으기',
    items: [
      { href: '/transactions', label: '내역', icon: MdReceiptLong },
      { href: BUDGET_HREF, label: '예산', icon: MdOutlineDonutLarge },
      { href: '/recurring', label: '고정비', icon: MdEventRepeat, feature: 'RECURRING' },
      { href: '/savings', label: '저축', icon: MdSavings, feature: 'SAVINGS' },
      { href: '/groups', label: '그룹', icon: MdFolder, feature: 'GROUPS' },
      { href: '/wishlist', label: '위시리스트', icon: MdChecklist, feature: 'WISHLIST' },
    ],
  },
  {
    title: '자산과 빚',
    items: [
      { href: '/assets', label: '자산', icon: MdAccountBalanceWallet, feature: 'ASSETS' },
      { href: '/accounts', label: '계좌', icon: MdCreditCard, feature: 'ASSETS' },
      { href: '/investments', label: '증권', icon: MdShowChart, feature: 'BROKERAGE' },
      { href: '/loans', label: '대출', icon: MdOutlineAccountBalance, feature: 'ASSETS' },
    ],
  },
  {
    title: '돌아보기',
    items: [
      { href: '/analytics', label: '분석', icon: MdBarChart, feature: 'ANALYTICS' },
      { href: '/analytics/year', label: '연말 결산', icon: MdEmojiEvents, feature: 'ANALYTICS' },
      { href: '/assets/compare', label: '월 비교', icon: MdCompareArrows, feature: 'ASSETS' },
    ],
  },
];

/** 이름은 화면마다 하나 — 탭·위 메뉴·전체 메뉴·제목이 같은 말을 쓴다. 데스크톱 머리글에 늘 보이는 화면. 나머지는 프로필 메뉴에 있다 */
const DESKTOP_NAV: (Pick<NavItem, 'href' | 'label' | 'feature'> & { also?: string[] })[] = [
  { href: '/', label: '홈' },
  { href: '/transactions', label: '내역' },
  { href: '/recurring', label: '고정비', feature: 'RECURRING' },
  { href: '/savings', label: '저축', feature: 'SAVINGS' },
  { href: '/assets', label: '자산', feature: 'ASSETS', also: ['/accounts', '/loans'] },
  { href: '/investments', label: '증권', feature: 'BROKERAGE' },
  { href: '/analytics', label: '분석', feature: 'ANALYTICS' },
];

export function desktopNav(pathname: string | null, features: Feature[] = []) {
  return DESKTOP_NAV.filter((item) => !item.feature || features.includes(item.feature)).map(({ also = [], ...item }) => ({
    ...item,
    active:
      item.href === '/'
        ? pathname === '/'
        : !!pathname && [item.href, ...also].some((href) => pathname === href || pathname.startsWith(`${href}/`)),
  }));
}

/**
 * 하단 탭의 넷째 칸. 자산을 못 쓰는 요금제는 분석, 그것도 못 쓰면 누구나 쓰는 예산 — 잠긴 화면으로 보내지 않는다.
 * 아직 모를 때는 '자산'으로 두어 탭이 바뀌어 보이지 않게
 */
export const fourthTab = (features?: Feature[]) =>
  !features || features.includes('ASSETS') ? '/assets' : features.includes('ANALYTICS') ? '/analytics' : BUDGET_HREF;

/** 하단 탭으로 바로 오는 화면은 뒤로 갈 곳이 없다 */
export const isRootTab = (pathname: string | null, features?: Feature[]) =>
  pathname === '/' || pathname === '/transactions' || pathname === fourthTab(features);

export function visibleSections(features: Feature[] = []) {
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.feature || features.includes(item.feature)),
  })).filter((section) => section.items.length > 0);
}

const PAGE_TITLES: Record<string, string> = {
  '/': '홈',
  '/transactions': '내역',
  '/analytics': '분석',
  '/analytics/year': '연말 결산',
  '/groups': '그룹',
  '/accounts': '계좌',
  '/loans': '대출',
  '/recurring': '고정비',
  '/savings': '저축',
  '/wishlist': '위시리스트',
  '/assets': '자산',
  '/assets/year': '연간 자산',
  '/assets/compare': '월 비교',
  '/investments': '증권',
  '/settings': '설정',
};

/** 헤더 제목. 그룹 상세처럼 주소가 바뀌는 화면은 상위 이름으로 */
export function pageTitle(pathname: string | null): string {
  if (!pathname) return '';
  return PAGE_TITLES[pathname] ?? (pathname.startsWith('/groups/') ? '그룹' : '');
}

/** 본문에 PageBar(제목 + 달·기간·탭)를 둔 화면 — 머리글이 제목을 또 내지 않는다 */
export const PAGES_WITH_OWN_H1 = ['/assets', '/assets/year', '/assets/compare', '/analytics', '/analytics/year', '/settings'];

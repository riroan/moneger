'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MdHome, MdMenu, MdReceiptLong } from 'react-icons/md';
import type { Plan } from '@prisma/client';
import type { Feature } from '@/lib/entitlements';
import MenuSheet from './MenuSheet';
import { enterByMenu } from '@/hooks/useFilterHandlers';
import { NAV_SECTIONS, fourthTab } from './nav';

interface BottomNavProps {
  /** undefined는 아직 모름(부팅 중) */
  features?: Feature[];
  plan?: Plan | null;
  userName?: string | null;
  userEmail?: string | null;
  onAdd: () => void;
  onLogout: () => void;
}

const TAB =
  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 h-14 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-blue';

/**
 * 모바일·태블릿 하단 탭 바(넓은 화면은 머리글의 메뉴). 떠 있던 + 버튼이 늘 목록의 금액을 가려서, 추가 버튼을 바 가운데로 옮겼다.
 * 시트·확인창이 뜨면 숨는다(globals.css의 .fab 규칙).
 */
export default function BottomNav({ features, plan, userName, userEmail, onAdd, onLogout }: BottomNavProps) {
  const pathname = usePathname() ?? '';
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const fourthHref = fourthTab(features);
  const fourth = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.href === fourthHref)!;
  const tabs = [
    { href: '/', label: '홈', icon: MdHome, active: pathname === '/' },
    { href: '/transactions', label: '내역', icon: MdReceiptLong, active: pathname === '/transactions' },
    // 예산은 설정 안의 탭이라 주소만으로는 켜지지 않고, 설정에 있는 동안은 '전체'가 켜진다
    { href: fourthHref, label: fourth.label, icon: fourth.icon, active: pathname.startsWith(fourthHref) },
  ];
  const isElsewhere = !tabs.some((tab) => tab.active);

  const renderTab = (tab: (typeof tabs)[number]) => (
    <Link
      key={tab.href}
      href={tab.href}
      aria-current={tab.active ? 'page' : undefined}
      onClick={(e) => {
        // 지금 보는 탭을 다시 누르면 맨 위로 — 긴 목록에서 되짚어 올라가지 않게. 이미 맨 위면 처음 상태로
        if (pathname !== tab.href) return enterByMenu(tab.href);
        e.preventDefault();
        if (window.scrollY <= 0) enterByMenu(tab.href);
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      }}
      className={`${TAB} ${tab.active ? 'text-accent-blue' : 'text-text-muted'}`}
    >
      <tab.icon className="text-2xl" aria-hidden />
      {tab.label}
    </Link>
  );

  return (
    <>
      <nav
        aria-label="주요 화면"
        className="fab fixed inset-x-0 bottom-0 z-[100] border-t border-[var(--border)] bg-bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center px-1">
          {renderTab(tabs[0])}
          {renderTab(tabs[1])}
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              onClick={onAdd}
              aria-label="내역 추가"
              className="flex h-11 w-14 items-center justify-center rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue text-3xl leading-none text-bg-primary cursor-pointer active:scale-95 transition-transform"
            >
              <span aria-hidden className="-mt-1">+</span>
            </button>
          </div>
          {renderTab(tabs[2])}
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isMenuOpen}
            className={`${TAB} ${isElsewhere ? 'text-accent-blue' : 'text-text-muted'}`}
          >
            <MdMenu className="text-2xl" aria-hidden />
            전체
          </button>
        </div>
      </nav>

      {isMenuOpen && (
        <MenuSheet
          features={features}
          plan={plan}
          userName={userName}
          userEmail={userEmail}
          onClose={() => setIsMenuOpen(false)}
          onLogout={onLogout}
        />
      )}
    </>
  );
}

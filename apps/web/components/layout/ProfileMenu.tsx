'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useEscapeKey, useOutsideClick } from '@/hooks';
import { MdSettings, MdLogout } from 'react-icons/md';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import type { Feature } from '@/lib/entitlements';
import ThemeSwitch from './ThemeSwitch';
import NavGrid from './NavGrid';

interface ProfileMenuProps {
  userName?: string | null;
  userEmail?: string | null;
  plan?: Plan | null;
  features?: Feature[];
  onLogout: () => void;
}

const ROW = 'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-[12px] px-2 text-left text-sm text-text-primary transition-colors hover:bg-bg-card-hover';

/**
 * 헤더 우측 프로필 아바타(플랜 테두리 장식) + 드롭다운 메뉴.
 * 메인(Header)과 설정 페이지가 같이 쓴다 — 모바일에선 하단 탭의 '전체' 시트가 대신한다. 항목은 nav.ts에서.
 */
export default function ProfileMenu({ userName, userEmail, plan, features, onLogout }: ProfileMenuProps) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const closeProfileMenu = useCallback(() => setIsProfileMenuOpen(false), []);
  useEscapeKey(isProfileMenuOpen, closeProfileMenu);
  const profileMenuRef = useOutsideClick<HTMLDivElement>(closeProfileMenu, isProfileMenuOpen);

  return (
    <div ref={profileMenuRef} className="relative">
      <div
        // 요금제는 늦게 알게 된다 — 테두리는 바깥으로 두르고 자리는 차지하지 않아 옆 버튼이 밀리지 않는다
        className={`rounded-[14px] ${
          plan === 'ULTIMATE'
            ? '-m-[3px] p-[3px] animate-spin-border'
            : plan === 'PRO'
            ? '-m-[3px] p-[3px] bg-gradient-to-br from-accent-mint to-accent-blue'
            : ''
        }`}
        style={plan === 'ULTIMATE' ? {
          background: 'conic-gradient(from var(--angle), #0a0a0a, #3a2d0a, #fbbf24, #1a1400, #0a0a0a, #b8860b, #fde68a, #0a0a0a)',
          boxShadow: '0 0 8px 1px rgba(180,140,30,0.25)',
        } : undefined}
      >
        <button aria-label="프로필 메뉴" aria-haspopup="menu" aria-expanded={isProfileMenuOpen}
          onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
          className="h-11 w-11 rounded-[12px] bg-gradient-to-br from-accent-purple to-accent-coral flex items-center justify-center font-semibold text-base cursor-pointer transition-transform hover:scale-105"
        >
          {userName ? userName.charAt(0) : (userEmail ? userEmail.charAt(0) : '?')}
        </button>
      </div>

      {isProfileMenuOpen && (
        // 낮은 창에서는 메뉴 안에서 넘긴다 — 맨 아래 '로그아웃'이 화면 밖으로 나가 누를 수 없었다
        <div className="absolute right-0 top-full z-[300] mt-2 max-h-[calc(100dvh-5.5rem)] w-72 select-none overflow-y-auto overflow-x-hidden overscroll-contain rounded-[12px] border border-[var(--border)] bg-bg-card px-3 py-3 shadow-2xl">
          <div className="px-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-text-primary">{userName || '사용자'}</span>
              {plan && <PlanBadge plan={plan} />}
            </div>
            <div className="mt-0.5 break-all text-xs text-text-secondary">{userEmail}</div>
          </div>

          <NavGrid features={features} onPick={closeProfileMenu} />

          <div className="mt-2 border-t border-[var(--border)] pt-2">
            <div className="-mx-1.5"><ThemeSwitch /></div>
            <Link href="/settings" onClick={closeProfileMenu} className={ROW}>
              <MdSettings aria-hidden className="text-lg text-text-secondary" /> 설정
            </Link>
            <button
              type="button"
              onClick={() => {
                closeProfileMenu();
                onLogout();
              }}
              className={ROW}
            >
              <MdLogout aria-hidden className="text-lg text-text-secondary" /> 로그아웃
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

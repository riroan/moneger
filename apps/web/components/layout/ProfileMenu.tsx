'use client';

import { useCallback, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useEscapeKey, useOutsideClick } from '@/hooks';
import { MdSettings, MdLogout } from 'react-icons/md';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import type { Feature } from '@/lib/entitlements';
import ThemeSwitch from './ThemeSwitch';
import { visibleSections } from './nav';

interface ProfileMenuProps {
  userName?: string | null;
  userEmail?: string | null;
  plan?: Plan | null;
  features?: Feature[];
  onLogout: () => void;
}

/**
 * 헤더 우측 프로필 아바타(플랜 테두리 장식) + 드롭다운 메뉴.
 * 메인(Header)과 설정 페이지가 같이 쓴다 — 모바일에선 하단 탭의 '전체' 시트가 대신한다. 항목은 nav.ts에서.
 */
export default function ProfileMenu({ userName, userEmail, plan, features, onLogout }: ProfileMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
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
        <div
          className="absolute top-full right-0 bg-bg-card border border-[var(--border)] rounded-[12px] overflow-hidden select-none z-[300] mt-2 min-w-[180px] shadow-2xl"
        >
          <div className="border-b border-[var(--border)] py-3 px-3.5">
            <div className="flex items-center gap-2">
              <div className="font-semibold text-text-primary text-sm">{userName || '사용자'}</div>
              {plan && <PlanBadge plan={plan} />}
            </div>
            <div className="text-text-secondary text-xs mt-0.5">{userEmail}</div>
          </div>
          <div className="py-1.5">
            <ThemeSwitch />
            {visibleSections(features).map((section) => (
              <div key={section.title} className="border-t border-[var(--border)] py-1">
                {section.items.map((item) => (
                  <button
                    key={item.href}
                    aria-current={pathname === item.href ? 'page' : undefined}
                    className={`w-full cursor-pointer px-3.5 py-2 text-left text-sm transition-colors ${
                      pathname === item.href ? 'bg-accent-blue/15 font-semibold text-accent-blue' : 'text-text-primary hover:bg-bg-card-hover'
                    }`}
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      router.push(item.href);
                    }}
                  >
                    <span className="flex items-center gap-2"><item.icon className="text-lg" /> {item.label}</span>
                  </button>
                ))}
              </div>
            ))}
            <div className="border-t border-[var(--border)]" />
            <button
              className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
              onClick={() => {
                setIsProfileMenuOpen(false);
                router.push('/settings');
              }}
            >
              <span className="flex items-center gap-2"><MdSettings className="text-lg" /> 설정</span>
            </button>
            <button
              className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onLogout();
              }}
            >
              <span className="flex items-center gap-2"><MdLogout className="text-lg" /> 로그아웃</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

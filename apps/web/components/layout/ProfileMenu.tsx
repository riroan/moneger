'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOutsideClick } from '@/hooks';
import {
  MdAccountBalanceWallet,
  MdSettings,
  MdLogout,
  MdBarChart,
  MdCompareArrows,
  MdEmojiEvents,
  MdChecklist,
  MdOutlineAccountBalance,
  MdCreditCard,
} from 'react-icons/md';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import type { Feature } from '@/lib/entitlements';
import ThemeSwitch from './ThemeSwitch';

interface ProfileMenuProps {
  userName?: string | null;
  userEmail?: string | null;
  plan?: Plan | null;
  features?: Feature[];
  onLogout: () => void;
}

/**
 * 헤더 우측 프로필 아바타(플랜 테두리 장식) + 드롭다운 메뉴.
 * 메인(Header)과 설정 페이지가 같이 쓴다 — 메뉴 항목은 여기 한 곳에서만 늘린다.
 */
export default function ProfileMenu({ userName, userEmail, plan, features, onLogout }: ProfileMenuProps) {
  const router = useRouter();
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const closeProfileMenu = useCallback(() => setIsProfileMenuOpen(false), []);
  const profileMenuRef = useOutsideClick<HTMLDivElement>(closeProfileMenu, isProfileMenuOpen);

  return (
    <div ref={profileMenuRef} className="relative">
      <div
        className={`rounded-lg sm:rounded-xl ${
          plan === 'ULTIMATE'
            ? 'p-[3px] animate-spin-border'
            : plan === 'PRO'
            ? 'p-[3px] bg-gradient-to-br from-accent-mint to-accent-blue'
            : ''
        }`}
        style={plan === 'ULTIMATE' ? {
          background: 'conic-gradient(from var(--angle), #0a0a0a, #3a2d0a, #fbbf24, #1a1400, #0a0a0a, #b8860b, #fde68a, #0a0a0a)',
          boxShadow: '0 0 8px 1px rgba(180,140,30,0.25)',
        } : undefined}
      >
        <button aria-label="프로필 메뉴" aria-haspopup="menu" aria-expanded={isProfileMenuOpen}
          onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
          className="tap-target w-9 h-9 sm:w-11 sm:h-11 rounded-[6px] sm:rounded-[10px] bg-gradient-to-br from-accent-purple to-accent-coral flex items-center justify-center font-semibold text-sm sm:text-base cursor-pointer transition-transform hover:scale-105"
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
            {features?.includes('ASSETS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/assets');
                }}
              >
                <span className="flex items-center gap-2"><MdAccountBalanceWallet className="text-lg" /> 자산 현황</span>
              </button>
            )}
            {features?.includes('ASSETS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/assets/compare');
                }}
              >
                <span className="flex items-center gap-2"><MdCompareArrows className="text-lg" /> 월 비교</span>
              </button>
            )}
            {features?.includes('ANALYTICS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/analytics');
                }}
              >
                <span className="flex items-center gap-2"><MdBarChart className="text-lg" /> 소비 분석</span>
              </button>
            )}
            {features?.includes('ANALYTICS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/analytics/year');
                }}
              >
                <span className="flex items-center gap-2"><MdEmojiEvents className="text-lg" /> 연말 결산</span>
              </button>
            )}
            {features?.includes('ASSETS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/accounts');
                }}
              >
                <span className="flex items-center gap-2"><MdCreditCard className="text-lg" /> 계좌</span>
              </button>
            )}
            {features?.includes('ASSETS') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/loans');
                }}
              >
                <span className="flex items-center gap-2"><MdOutlineAccountBalance className="text-lg" /> 대출</span>
              </button>
            )}
            {features?.includes('WISHLIST') && (
              <button
                className="w-full text-left text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer py-2.5 px-3.5 text-sm"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  router.push('/wishlist');
                }}
              >
                <span className="flex items-center gap-2"><MdChecklist className="text-lg" /> 위시리스트</span>
              </button>
            )}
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

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MdChevronRight, MdLogout, MdSettings } from 'react-icons/md';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import { useBottomSheet, useEscapeKey } from '@/hooks';
import type { Feature } from '@/lib/entitlements';
import { visibleSections } from './nav';
import ThemeSwitch from './ThemeSwitch';

interface MenuSheetProps {
  features?: Feature[];
  plan?: Plan | null;
  userName?: string | null;
  userEmail?: string | null;
  onClose: () => void;
  onLogout: () => void;
}

/** 모바일 '전체' 시트 — 모든 화면을 묶음별로 보여 준다. 화면을 골라 누르면 닫힌다 */
export default function MenuSheet({ features, plan, userName, userEmail, onClose, onLogout }: MenuSheetProps) {
  const pathname = usePathname();
  useEscapeKey(true, onClose);
  const sheetRef = useBottomSheet(onClose);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/70 animate-[fadeIn_0.2s_ease-out] lg:hidden"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="전체 메뉴"
        onClick={(e) => e.stopPropagation()}
        className="sheet relative w-full max-w-md max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-[24px] border border-b-0 border-[var(--border)] bg-bg-card px-4 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-[slideUp_0.25s_ease-out]"
      >
        <Link
          href="/settings"
          onClick={onClose}
          className="mr-10 flex min-h-11 items-center gap-3 rounded-[12px]"
        >
          <span
            aria-hidden
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-accent-purple to-accent-coral text-base font-bold text-white"
          >
            {(userName || userEmail || 'U').charAt(0)}
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-base font-semibold text-text-primary">{userName || '사용자'}</span>
              {plan && <PlanBadge plan={plan} />}
            </span>
            <span className="block break-all text-xs text-text-muted">{userEmail}</span>
          </span>
        </Link>

        {visibleSections(features).map((section) => (
          <section key={section.title} className="mt-2 border-t border-[var(--border)] pt-2">
            <h2 className="mb-1 px-2 text-xs font-medium text-text-muted">{section.title}</h2>
            <ul className="grid grid-cols-2 gap-x-2">
              {section.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-[12px] px-2 text-base font-medium transition-colors ${
                        active
                          ? 'bg-accent-mint/15 text-accent-mint'
                          : 'text-text-primary active:bg-bg-card-hover'
                      }`}
                    >
                      <item.icon aria-hidden className={`shrink-0 text-xl ${active ? '' : 'text-text-secondary'}`} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <div className="mt-2 border-t border-[var(--border)] px-2 pt-2">
          <div className="-mx-3.5"><ThemeSwitch /></div>
          <Link href="/settings" onClick={onClose} className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
            <MdSettings aria-hidden className="text-lg" /> 설정
            <MdChevronRight aria-hidden className="ml-auto text-lg text-text-muted" />
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex min-h-11 w-full items-center gap-2 text-left text-sm text-text-primary cursor-pointer"
          >
            <MdLogout aria-hidden className="text-lg" /> 로그아웃
          </button>
        </div>

        <p className="mt-3 flex justify-center gap-4 text-xs text-text-muted">
          <Link href="/terms" className="tap-target">이용약관</Link>
          <Link href="/privacy" className="tap-target">개인정보 처리방침</Link>
        </p>

        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-2 top-5 inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary cursor-pointer"
        >
          ×
        </button>
      </div>
    </div>
  );
}

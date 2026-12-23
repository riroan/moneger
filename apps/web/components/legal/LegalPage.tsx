'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MdDarkMode, MdLightMode } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import { useTheme } from '@/contexts/ThemeContext';
import Footer from '@/components/layout/Footer';

interface LegalPageProps {
  title: string;
  effectiveDate: string;
  intro: ReactNode;
  children: ReactNode;
}

/** 이용약관·개인정보 처리방침의 틀. 색은 토큰만 쓴다 — 전에는 흰 상자가 박혀 있어 다크에서 표를 읽을 수 없었다 */
export default function LegalPage({ title, effectiveDate, intro, children }: LegalPageProps) {
  const { userId, fetchSession } = useAuthStore();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />

      <div className="relative z-10 mx-auto max-w-[800px] p-4 sm:p-10">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" aria-label="MONEGER 홈으로" className="flex items-center gap-3">
            <Image src="/logo.svg" alt="" width={44} height={44} className="h-11 w-11 rounded-[12px]" />
            <span className="hidden text-xl font-bold tracking-tight text-text-primary sm:block">MONEGER</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="다크 모드"
              onClick={toggleTheme}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-[var(--border)] bg-bg-card text-xl text-text-secondary transition-colors hover:bg-bg-card-hover cursor-pointer"
            >
              {theme === 'dark' ? <MdDarkMode aria-hidden /> : <MdLightMode aria-hidden />}
            </button>
            <Link
              href={userId ? '/' : '/login'}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue px-4 text-sm font-semibold text-bg-primary"
            >
              {userId ? '홈으로' : '시작하기'}
            </Link>
          </div>
        </header>

        <main>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-text-muted">시행일: {effectiveDate}</p>
          <div className="mt-5 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 text-base leading-7 text-text-secondary sm:rounded-[20px] sm:p-6">
            {intro}
          </div>
          <div className="mt-8">{children}</div>
        </main>

        <Footer />
      </div>
    </>
  );
}

export function LegalSection({ num, title, children }: { num: number; title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-4 flex items-baseline gap-2 border-b border-[var(--border)] pb-3 text-lg font-semibold text-text-primary">
        <span className="tabular-nums text-accent-mint">{num}</span>
        {title}
      </h2>
      <div className="leading-relaxed text-text-secondary">{children}</div>
    </section>
  );
}

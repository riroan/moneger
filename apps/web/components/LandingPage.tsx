'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { IconType } from 'react-icons';
import { FaMoneyBillWave, FaCreditCard, FaChartLine } from 'react-icons/fa';
import { MdAccountBalanceWallet, MdArrowForward, MdDarkMode, MdLightMode, MdLock } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import ShareBar from '@/components/common/ShareBar';
import { useTheme } from '@/contexts/ThemeContext';
import { CARD_FRAME } from '@/components/common';

// 색·글꼴·테마는 앱과 같은 토큰을 쓴다. 전에는 외부 글꼴(Outfit)과 전용 색을 따로 받아,
// 로그인한 사람의 홈 첫 HTML에서도 외부 CSS를 기다렸고 여기서 바꾼 테마가 로그인 화면에 이어지지 않았다.

const CTA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-accent-mint to-accent-blue px-7 font-semibold text-bg-primary transition-shadow hover:shadow-[0_8px_32px_var(--glow-mint)]';

const FEATURES: { Icon: IconType; title: string; description: string; tone: string }[] = [
  { Icon: FaMoneyBillWave, title: '수입 관리', description: '다양한 수입원을 등록하고 현금 흐름을 한눈에 파악하세요', tone: 'text-accent-mint' },
  { Icon: FaCreditCard, title: '지출 분석', description: '카테고리마다 얼마를 썼는지 보고 소비 패턴을 분석하세요', tone: 'text-accent-coral' },
  { Icon: FaChartLine, title: '저축 목표', description: '목표를 설정하고 저축 현황을 시각적으로 추적하세요', tone: 'text-accent-blue' },
  { Icon: MdAccountBalanceWallet, title: '잔액 관리', description: '전월 대비 잔액 변화를 확인하고 재정 상태를 파악하세요', tone: 'text-accent-purple' },
];

// 예시 숫자끼리는 맞아떨어진다: 수입 280만 − 지출 64만 − 저축 50만 = 잔액 166만, 카테고리 합 = 지출
const SAMPLE_ROWS = [
  { label: '수입', value: formatSignedCurrency(2_800_000), tone: 'text-accent-mint', dot: 'bg-accent-mint' },
  { label: '지출', value: formatSignedCurrency(-640_000), tone: 'text-accent-coral', dot: 'bg-accent-coral' },
  { label: '저축', value: formatCurrency(500_000), tone: 'text-accent-blue', dot: 'bg-accent-blue' },
];

const SAMPLE_CATEGORIES = [
  { key: 'food', label: '식비', amount: 320_000, color: 'var(--accent-blue)' },
  { key: 'shopping', label: '쇼핑', amount: 192_000, color: 'var(--accent-purple)' },
  { key: 'transport', label: '교통비', amount: 128_000, color: 'var(--accent-mint)' },
];

/** 실제 홈 화면과 같은 모양의 예시. 숫자는 지어낸 것이라 화면 낭독에서는 뺀다. */
function AppPreview() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className={`${CARD_FRAME} px-5 pb-2 pt-5`}>
        <p className="text-sm text-text-secondary">잔액</p>
        <p className="mt-1 whitespace-nowrap text-[min(2.25rem,10vw)] font-bold leading-tight tracking-tight tabular-nums">{formatCurrency(1_660_000)}</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-bg-secondary">
          <div className="h-full w-[43%] rounded-full bg-accent-mint" />
        </div>
        <p className="mt-1.5 flex justify-between text-xs tabular-nums text-text-muted">
          <span>예산 43% 사용</span>
          <span>{formatCurrency(860_000)} 남음</span>
        </p>
        <ul className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {SAMPLE_ROWS.map((row) => (
            <li key={row.label} className="flex min-h-11 items-center gap-2">
              <span className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
              <span className="text-sm text-text-secondary">{row.label}</span>
              <span className={`ml-auto whitespace-nowrap font-semibold tabular-nums ${row.tone}`}>{row.value}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={`${CARD_FRAME} px-5 pb-4 pt-5`}>
        <p className="mb-4 font-semibold">카테고리별 지출</p>
        <ShareBar
          items={SAMPLE_CATEGORIES.map(({ key, label, amount, color }) => ({ key, label, color, ratio: amount / 6400, value: formatCurrency(amount) }))}
        />
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { toggleTheme } = useTheme();

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-bg-primary text-text-primary">
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />

      <header className="relative z-10 mx-auto flex max-w-[1152px] items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
        <div className="flex items-center gap-3">
          <Image src="/logo.svg" alt="" width={40} height={40} loading="eager" className="h-10 w-10 rounded-[12px]" />
          <span className="text-lg font-bold tracking-tight max-[359px]:sr-only">MONEGER</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="테마 전환"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-xl text-text-secondary hover:bg-bg-card cursor-pointer"
          >
            {/* 테마는 첫 스크립트가 정하므로 아이콘도 CSS로 고른다 — 서버 HTML과 어긋나지 않게 */}
            <MdLightMode className="[[data-theme=light]_&]:hidden" />
            <MdDarkMode className="hidden [[data-theme=light]_&]:block" />
          </button>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-[12px] border border-[var(--border)] bg-bg-card px-4 text-sm font-semibold hover:bg-bg-card-hover"
          >
            로그인
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1152px] px-4 sm:px-6">
        <section className="grid items-center gap-10 pb-16 pt-10 lg:min-h-[calc(100svh-5rem)] lg:grid-cols-2 lg:gap-12 lg:py-16">
          <div>
            <p className="text-sm font-medium text-accent-mint">당신의 재정 파트너</p>
            <h1 className="mt-3 text-[min(2.5rem,11.5vw)] font-bold leading-[1.2] tracking-tight [word-break:keep-all] sm:text-5xl sm:leading-[1.2]">
              <span className="bg-gradient-to-r from-accent-mint to-accent-blue bg-clip-text text-transparent">스마트한</span>
              <br />
              자산 관리의 시작
            </h1>
            <p className="mt-5 max-w-[30rem] text-base leading-7 text-text-secondary [word-break:keep-all] sm:text-lg sm:leading-8">
              수입과 지출을 한눈에 파악하고, 카테고리별 예산을 설정하여 체계적인 자산 관리를 시작하세요.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className={`${CTA} max-sm:w-full`}>
                무료로 시작하기 <MdArrowForward aria-hidden />
              </Link>
              <a
                href="#features"
                className="inline-flex min-h-12 items-center justify-center rounded-[14px] border border-[var(--border)] bg-bg-card px-7 font-semibold text-text-secondary hover:bg-bg-card-hover max-sm:w-full"
              >
                둘러보기
              </a>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
              <li>무료 이용</li>
              <li>광고 없음</li>
              <li className="flex items-center gap-1">
                <MdLock aria-hidden /> 데이터 보안
              </li>
            </ul>
          </div>

          <AppPreview />
        </section>

        <section id="features" className="scroll-mt-6 py-12 sm:py-16">
          <h2 className="text-center text-[1.75rem] font-bold leading-tight [word-break:keep-all] sm:text-4xl">모든 것을 한 곳에서</h2>
          <p className="mx-auto mt-3 max-w-[30rem] text-center text-text-secondary [word-break:keep-all]">
            복잡한 자산 관리를 간단하게.<br />MONEGER와 함께 재정 목표를 달성하세요.
          </p>
          <ul className={`${CARD_FRAME} mt-8 px-5 max-sm:divide-y max-sm:divide-[var(--border)] sm:grid sm:grid-cols-2 sm:gap-x-12 sm:px-8 sm:py-3`}>
            {FEATURES.map(({ Icon, title, description, tone }) => (
              <li key={title} className="flex items-start gap-4 py-5">
                <Icon aria-hidden className={`mt-0.5 shrink-0 text-2xl ${tone}`} />
                <div className="min-w-0">
                  <h3 className="font-semibold sm:text-lg">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-text-secondary [word-break:keep-all]">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="py-12 text-center sm:py-20">
          <h2 className="text-[1.75rem] font-bold leading-tight [word-break:keep-all] sm:text-4xl">내 돈의 흐름을 한눈에</h2>
          <p className="mt-3 text-text-secondary [word-break:keep-all]">30초 회원가입. 카드 등록 없이 무료로 시작하세요.</p>
          <Link href="/login" className={`${CTA} mt-8 max-sm:w-full`}>
            시작하기
          </Link>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--border)] pb-[calc(2rem+env(safe-area-inset-bottom))] pt-8 text-center text-sm text-text-muted">
        <p className="flex items-center justify-center gap-4">
          <Link href="/terms" className="tap-target hover:text-text-secondary">이용약관</Link>
          <Link href="/privacy" className="tap-target hover:text-text-secondary">개인정보 처리방침</Link>
        </p>
        <p className="mt-3">© 2026 MONEGER. All rights reserved.</p>
      </footer>
    </div>
  );
}

'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { IconType } from 'react-icons';
import { FaMoneyBillWave, FaCreditCard, FaChartLine } from 'react-icons/fa';
import {
  MdAccountBalanceWallet,
  MdArrowForward,
  MdDarkMode,
  MdHistory,
  MdInventory,
  MdLightMode,
  MdLock,
  MdMovie,
  MdPieChart,
  MdRestaurant,
  MdSavings,
} from 'react-icons/md';
import { Donut } from '@/components/common';
import { useTheme } from '@/contexts/ThemeContext';

// 색·글꼴·테마는 앱과 같은 토큰을 쓴다. 전에는 외부 글꼴(Outfit)과 전용 색을 따로 받아,
// 로그인한 사람의 홈 첫 HTML에서도 외부 CSS를 기다렸고 여기서 바꾼 테마가 로그인 화면에 이어지지 않았다.

const CARD = 'rounded-[16px] border border-[var(--border)] bg-bg-card sm:rounded-[20px]';
const CTA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-accent-mint to-accent-blue px-7 font-semibold text-bg-primary transition-shadow hover:shadow-[0_8px_32px_var(--glow-mint)]';

const FEATURES: { Icon: IconType; title: string; description: string; tone: string }[] = [
  { Icon: FaMoneyBillWave, title: '수입 관리', description: '다양한 수입원을 등록하고 현금 흐름을 한눈에 파악하세요', tone: 'bg-accent-mint/15 text-accent-mint' },
  { Icon: FaCreditCard, title: '지출 분석', description: '카테고리마다 얼마를 썼는지 보고 소비 패턴을 분석하세요', tone: 'bg-accent-coral/15 text-accent-coral' },
  { Icon: FaChartLine, title: '저축 목표', description: '목표를 설정하고 저축 현황을 시각적으로 추적하세요', tone: 'bg-accent-blue/15 text-accent-blue' },
  { Icon: MdAccountBalanceWallet, title: '잔액 관리', description: '전월 대비 잔액 변화를 확인하고 재정 상태를 파악하세요', tone: 'bg-accent-purple/15 text-accent-purple' },
];

const SAMPLE_CATEGORIES: { name: string; amount: string; percent: number; color: string; Icon: IconType }[] = [
  { name: '기타지출', amount: '₩150,000', percent: 75, color: 'var(--accent-purple)', Icon: MdInventory },
  { name: '문화생활', amount: '₩30,000', percent: 15, color: 'var(--accent-blue)', Icon: MdMovie },
  { name: '식비', amount: '₩20,000', percent: 10, color: 'var(--accent-mint)', Icon: MdRestaurant },
];

const SAMPLE_HISTORY: { name: string; when: string; amount: string; tone: string; Icon: IconType }[] = [
  { name: '적금', when: '1월 25일', amount: '₩200,000', tone: 'text-accent-blue', Icon: MdSavings },
  { name: '식비', when: '1월 20일', amount: '₩20,000', tone: 'text-accent-coral', Icon: MdRestaurant },
  { name: '월급', when: '1월 10일', amount: '₩500,000', tone: 'text-accent-mint', Icon: FaMoneyBillWave },
];

function SampleStat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`${CARD} min-w-0 p-3 sm:p-4`}>
      <p className="whitespace-nowrap text-xs text-text-muted">{label}</p>
      <p className={`mt-1 whitespace-nowrap text-[min(0.875rem,4vw)] font-bold tabular-nums sm:text-lg ${tone}`}>{value}</p>
    </div>
  );
}

/** 화면 모양을 보여 주는 예시. 숫자는 지어낸 것이라 화면 낭독에서는 뺀다. */
function AppPreview() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <SampleStat label="수입" value="₩500,000" tone="text-accent-mint" />
        <SampleStat label="지출" value="₩200,000" tone="text-accent-coral" />
        <SampleStat label="저축" value="₩200,000" tone="text-accent-blue" />
      </div>

      <div className={`${CARD} p-4 sm:p-5`}>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <MdPieChart className="text-lg text-accent-blue" /> 카테고리별 지출
        </p>
        <div className="mt-4 flex items-center gap-5">
          <div className="relative shrink-0">
            <Donut slices={SAMPLE_CATEGORIES.map((c) => ({ id: c.name, value: c.percent, color: c.color }))} size={112} thickness={16} />
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-3">
            {SAMPLE_CATEGORIES.map((category) => (
              <li key={category.name} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap text-text-secondary">{category.name}</span>
                  <span className="tabular-nums text-text-muted">{category.percent}%</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-bg-secondary">
                  <div className="h-full rounded-full" style={{ width: `${category.percent}%`, backgroundColor: category.color }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={`${CARD} px-4 pb-1 pt-4 sm:px-5`}>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <MdHistory className="text-lg text-accent-mint" /> 최근 내역
        </p>
        <ul className="mt-1 divide-y divide-[var(--border)]">
          {SAMPLE_HISTORY.map(({ name, when, amount, tone, Icon }) => (
            <li key={name} className="flex items-center gap-3 py-2.5">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-bg-secondary ${tone}`}>
                <Icon />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium">
                {name}
                <span className="ml-2 text-xs font-normal text-text-muted">{when}</span>
              </span>
              <span className={`whitespace-nowrap text-sm font-semibold tabular-nums ${tone}`}>{amount}</span>
            </li>
          ))}
        </ul>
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
            <h1 className="mt-3 text-[2.5rem] font-bold leading-[1.2] tracking-tight [word-break:keep-all] sm:text-5xl sm:leading-[1.2]">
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
            복잡한 자산 관리를 간단하게. MONEGER와 함께 재정 목표를 달성하세요.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
            {FEATURES.map(({ Icon, title, description, tone }) => (
              <div key={title} className={`${CARD} flex items-start gap-4 p-4 sm:p-6`}>
                <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-xl ${tone}`}>
                  <Icon />
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold sm:text-lg">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-text-secondary [word-break:keep-all]">{description}</p>
                </div>
              </div>
            ))}
          </div>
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

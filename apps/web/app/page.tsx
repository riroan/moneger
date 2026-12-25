'use client';

import { useRouter } from 'next/navigation';
import { useAuthStore, useModalStore, useTransactionStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import DashboardTab from '@/components/tabs/DashboardTab';
import HomeSkeleton from '@/components/dashboard/HomeSkeleton';
import LandingPage from '@/components/LandingPage';
import type { TransactionWithCategory } from '@/types';

export default function Home() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.userId);
  const isAuthLoading = useAuthStore((state) => state.isLoading);
  const { openEditModal, openSavingsTransactionModal } = useModalStore();
  const resetFilters = useTransactionStore((state) => state.resetFilters);

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  // 세션을 확인하기 전에는 랜딩과 앱 뼈대를 둘 다 그려 두고 CSS로 하나만 보인다(globals.css .boot-*).
  // 전에는 확인이 끝날 때까지 빈 화면이었고, 첫 HTML도 비어 검색엔진이 읽을 내용이 없었다.
  return (
    <>
      {!userId && (
        <div className={isAuthLoading ? 'boot-landing' : undefined}>
          <LandingPage />
        </div>
      )}
      {/* 랜딩만 보일 때도 MainLayout이 세션을 확인한다 */}
      {(userId || isAuthLoading) && (
        <div className={userId ? undefined : 'boot-app'}>
          <MainLayout skeleton={<HomeSkeleton />}>
            {userId && (
              <DashboardTab
                onTransactionClick={handleTransactionClick}
                onViewAllTransactions={() => {
                  // '전체 보기'인데 전에 걸어 둔 조건이 남아 있으면 일부만 보인다
                  resetFilters();
                  router.push('/transactions');
                }}
                onViewSavings={() => router.push('/savings')}
                onViewBudget={(month) => router.push(`/settings?tab=budget${month ? `&month=${month}` : ''}`)}
                onViewGroups={() => router.push('/groups')}
                onViewRecurring={() => router.push('/recurring')}
              />
            )}
          </MainLayout>
        </div>
      )}
    </>
  );
}

'use client';

import { useEffect, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useAuthStore, useAppStore, useModalStore, useCategoryStore, useTransactionStore } from '@/stores';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useTransactionHandlers } from '@/hooks/useTransactionHandlers';
import { usePlan } from '@/hooks';
import { LockedFeature } from '@/components/common';
import type { Feature } from '@/lib/entitlements';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import FAB from '@/components/layout/FAB';
import BottomNav from './BottomNav';

const TransactionModal = dynamic(() => import('@/components/modals/TransactionModal'), { ssr: false });
const EditTransactionModal = dynamic(() => import('@/components/modals/EditTransactionModal'), { ssr: false });
const DeleteConfirmModal = dynamic(() => import('@/components/modals/DeleteConfirmModal'), { ssr: false });
const EditSavingsTransactionModal = dynamic(() => import('@/components/savings/EditSavingsTransactionModal'), { ssr: false });

interface MainLayoutProps {
  children: ReactNode;
  requiredFeature?: Feature;
}

export default function MainLayout({ children, requiredFeature }: MainLayoutProps) {
  const pathname = usePathname();

  // Auth store
  const { userId, userName, userEmail, isLoading: isAuthLoading, fetchSession, logout } = useAuthStore();

  // App store
  const { currentDate, goToPreviousMonth, goToNextMonth, goToMonth, setIsMobile } = useAppStore();

  // Transaction store (Header용 최소 데이터만)
  const oldestTransactionDate = useTransactionStore((state) => state.oldestTransactionDate);

  // Modal store
  const {
    isTransactionModalOpen,
    isEditModalOpen,
    isDeleteConfirmOpen,
    isSavingsTransactionModalOpen,
    editingTransaction,
    isSubmitting,
    openTransactionModal,
    openDeleteConfirm,
  } = useModalStore();

  // Category store
  const categories = useCategoryStore((state) => state.categories);
  const isCategoriesLoading = useCategoryStore((state) => state.isLoading);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  // Hooks
  const { refreshData } = useDashboardData();
  const { plan, features, isLoading: isPlanLoading } = usePlan(userId);

  // 요금제 게이트: requiredFeature가 있고 권한이 없으면 잠금 화면을 보여준다.
  const isLocked = !!requiredFeature && !isPlanLoading && !features.includes(requiredFeature);
  const showChildren = !requiredFeature || (!isPlanLoading && features.includes(requiredFeature));

  const { handleSubmitTransaction, handleEditTransaction, handleDeleteTransaction, handleDeleteSavingsTransaction } =
    useTransactionHandlers({
      onSuccess: refreshData,
    });

  // 카테고리는 대시보드 bootstrap에서만 채워진다. 다른 페이지로 바로 들어오면(PWA 재실행·딥링크)
  // 비어 있어 내역 추가가 불가능했다(카테고리 필수) → 추가·수정 시트를 열 때 비어 있으면 불러온다.
  useEffect(() => {
    if (!userId || categories.length > 0 || isCategoriesLoading) return;
    if (!isTransactionModalOpen && !isEditModalOpen) return;
    fetchCategories(userId);
  }, [userId, categories.length, isCategoriesLoading, isTransactionModalOpen, isEditModalOpen, fetchCategories]);

  const showFab =
    pathname !== '/savings' &&
    pathname !== '/groups' &&
    pathname !== '/assets' &&
    pathname !== '/wishlist' &&
    pathname !== '/loans' &&
    pathname !== '/accounts';

  // Initialize auth on mount
  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  // Check mobile on mount and resize
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, [setIsMobile]);

  // Disable body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow =
      isTransactionModalOpen || isEditModalOpen || isDeleteConfirmOpen || isSavingsTransactionModalOpen
        ? 'hidden'
        : 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isTransactionModalOpen, isEditModalOpen, isDeleteConfirmOpen, isSavingsTransactionModalOpen]);

  if (isAuthLoading) return null;
  if (!userId) return null;

  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />

      <div className="relative z-10 max-w-[1400px] mx-auto p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pb-4">
        <Header
          userName={userName}
          userEmail={userEmail}
          currentDate={currentDate}
          onPreviousMonth={goToPreviousMonth}
          onNextMonth={goToNextMonth}
          onMonthSelect={goToMonth}
          onLogout={logout}
          oldestDate={oldestTransactionDate}
          showDatePicker={pathname === '/'}
          plan={plan}
          features={features}
        />

        <main>
          {isLocked && requiredFeature && <LockedFeature feature={requiredFeature} />}
          {showChildren && children}
        </main>

        <Footer />
      </div>

      <FAB onClick={openTransactionModal} visible={showFab} />
      <BottomNav
        features={features}
        plan={plan}
        userName={userName}
        userEmail={userEmail}
        onAdd={openTransactionModal}
        onLogout={logout}
      />

      <TransactionModal
        isOpen={isTransactionModalOpen}
        onClose={useModalStore.getState().closeTransactionModal}
        onSubmit={handleSubmitTransaction}
        categories={categories}
        userId={userId}
        isSubmitting={isSubmitting}
      />

      <EditTransactionModal
        isOpen={isEditModalOpen}
        transaction={editingTransaction}
        onClose={useModalStore.getState().closeEditModal}
        onSubmit={handleEditTransaction}
        onDelete={openDeleteConfirm}
        categories={categories}
        userId={userId}
        isSubmitting={isSubmitting}
      />

      <DeleteConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={useModalStore.getState().closeDeleteConfirm}
        onConfirm={handleDeleteTransaction}
        isSubmitting={isSubmitting}
      />

      <EditSavingsTransactionModal
        isOpen={isSavingsTransactionModalOpen}
        transaction={editingTransaction}
        onClose={useModalStore.getState().closeSavingsTransactionModal}
        onDelete={handleDeleteSavingsTransaction}
        isSubmitting={isSubmitting}
      />
    </>
  );
}

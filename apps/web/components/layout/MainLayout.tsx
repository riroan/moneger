'use client';

import { Fragment, useCallback, useEffect, useState, ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { lazyClient } from '@/lib/client/lazy-client';
import { useAuthStore, useAppStore, useModalStore, useCategoryStore, useTransactionStore } from '@/stores';
import { onOtherTab } from '@/lib/client/tab-sync';
import { useLogout } from '@/hooks/useLogout';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useTransactionHandlers } from '@/hooks/useTransactionHandlers';
import { usePlan } from '@/hooks';
import { LoadError, LockedFeature, PageSkeleton } from '@/components/common';
import { loadApi, peekApi, useOutdated } from '@/lib/client/api';
import { takeDraft } from '@/lib/client/draft';
import { assetReportUrl, currentMonthKey } from '@/lib/client/asset-report-url';
import { prefetchTransactions } from '@/hooks/useTransactions';
import type { Feature } from '@/lib/entitlements';
import Header, { APP_FRAME } from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import BottomNav from './BottomNav';
import ConnectionNotice from './ConnectionNotice';
import PullToRefresh from './PullToRefresh';
import { DESCRIPTIONS_URL, QUICK_PICKS_URL } from '@/lib/client/quick-picks-url';
import { preloadCharts } from '@/components/charts/load';
import { syncDialogGuard } from '@/lib/client/dialog-layers';
import { onSignedOut } from '@/lib/client/signed-out';
import { SIGNED_OUT_ERROR } from '@/lib/client/error-text';
import { useToast } from '@/contexts/ToastContext';
import { seoulTime } from '@moneger/shared';

const TransactionModal = lazyClient(() => import('@/components/modals/TransactionModal'));
const EditTransactionModal = lazyClient(() => import('@/components/modals/EditTransactionModal'));
const DeleteConfirmModal = lazyClient(() => import('@/components/modals/DeleteConfirmModal'));
const EditSavingsTransactionModal = lazyClient(() => import('@/components/savings/EditSavingsTransactionModal'));

/** 시트는 처음 열 때 만든다 — 열지도 않은 시트 네 개의 코드를 첫 화면과 함께 받지 않는다 */
function useOpenedOnce(isOpen: boolean) {
  const [opened, setOpened] = useState(isOpen);
  if (isOpen && !opened) setOpened(true);
  return opened;
}

interface MainLayoutProps {
  children: ReactNode;
  requiredFeature?: Feature;
  /** 세션·요금제를 확인하는 동안의 모습 */
  skeleton?: ReactNode;
}

const thisMonth = () => ({ year: seoulTime().getFullYear(), month: seoulTime().getMonth() + 1 });

/** 화면의 '오늘'이 어느 날인지. 화면을 옮겨도 이어진다 */
let drawnOn = seoulTime();

export default function MainLayout({ children, requiredFeature, skeleton = <PageSkeleton /> }: MainLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isHome = pathname === '/';
  const { showToast } = useToast();

  // 시트를 닫고 다른 화면으로 옮겨 가면 '뒤로'를 지키는 자리도 바뀐다
  useEffect(syncDialogGuard, [pathname]);

  // Auth store
  const { userId, userName, userEmail, isLoading: isAuthLoading, fetchSession } = useAuthStore();
  const logout = useLogout();

  // App store
  const { currentDate, goToMonth, setIsMobile } = useAppStore();

  // Transaction store (Header용 최소 데이터만)
  const oldestTransactionDate = useTransactionStore((state) => state.oldestTransactionDate);
  // 아직 하나도 적지 않은 사람은 이번 달이 첫 달이다 — 빈 달로 끝없이 넘어가지 않게(MonthStepper와 같은 규칙)
  const hasNoRecords = useTransactionStore((state) => !state.isLoadingTransactions && state.summary !== null && state.oldestTransactionDate === null);

  // Modal store
  const {
    isTransactionModalOpen,
    isEditModalOpen,
    isDeleteConfirmOpen,
    isSavingsTransactionModalOpen,
    editingTransaction,
    preset,
    isSubmitting,
    openTransactionModal,
    openDeleteConfirm,
  } = useModalStore();

  // Category store
  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  // Hooks
  const { refreshData } = useDashboardData({ load: isHome });
  const isApiOutdated = useOutdated();
  const isHomeOutdated = useTransactionStore((state) => state.isOutdated && state.summary !== null);
  const isOutdated = isApiOutdated || (isHome && isHomeOutdated);
  const { plan, features, isLoading: isPlanLoading, isUnknown: isPlanUnknown, refetch: refetchPlan } = usePlan(userId);
  // 세션이나 요금제를 아직 모르면 뼈대만 — 머리글과 탭 바는 처음부터 제자리에 있다
  const isBooting = !userId || isPlanLoading;

  // 요금제 게이트: requiredFeature가 있고 권한이 없으면 잠금 화면을 보여준다.
  const isLocked = !!requiredFeature && !isBooting && !isPlanUnknown && !features.includes(requiredFeature);
  const showChildren = requiredFeature ? !isBooting && features.includes(requiredFeature) : !!userId;

  const { handleSubmitTransaction, handleEditTransaction, handleDeleteTransaction, handleDeleteSavingsTransaction } =
    useTransactionHandlers({
      onSuccess: refreshData,
    });

  // 카테고리는 대시보드 bootstrap에서만 채워진다. 다른 페이지로 바로 들어오면(PWA 재실행·딥링크)
  // 비어 있어 내역 추가가 불가능했다(카테고리 필수) → 추가·수정 시트를 열 때 비어 있으면 불러온다.
  // 열 때 한 번만. 실패가 끝날 때마다 다시 부르면 서버가 아프거나 인터넷이 끊긴 동안 쉬지 않고 묻는다(3초에 115번) — 그다음은 '다시 시도'로
  useEffect(() => {
    if (!userId || categories.length > 0 || useCategoryStore.getState().isLoading) return;
    if (!isTransactionModalOpen && !isEditModalOpen) return;
    fetchCategories(userId);
  }, [userId, categories.length, isTransactionModalOpen, isEditModalOpen, fetchCategories]);

  // 적던 시트를 둔 채 앱이 꺼졌으면(은행 앱을 보고 온 사이) 이어 적게 한다
  useEffect(() => {
    const draft = userId ? takeDraft(userId) : null;
    if (!draft) return;
    useModalStore.getState().openTransactionModalWith({ draft });
    showToast('적던 내용을 불러왔습니다', 'info');
  }, [userId, showToast]);

  const mountTransactionModal = useOpenedOnce(isTransactionModalOpen);
  const mountEditModal = useOpenedOnce(isEditModalOpen);
  const mountDeleteConfirm = useOpenedOnce(isDeleteConfirmOpen);
  const mountSavingsModal = useOpenedOnce(isSavingsTransactionModalOpen);

  const hasGroups = features.includes('GROUPS');
  // 가장 자주 여는 두 시트는 화면이 뜬 뒤 미리 받아 둔다
  useEffect(() => {
    if (!userId) return;
    const id = window.setTimeout(() => {
      void TransactionModal.preload().catch(() => {});
      void EditTransactionModal.preload().catch(() => {});
      void EditSavingsTransactionModal.preload().catch(() => {});
      void DeleteConfirmModal.preload().catch(() => {});
      // 시트 안 내용도 — 열린 뒤에 채워지면 누르려던 칸이 밀린다
      for (const url of [QUICK_PICKS_URL, DESCRIPTIONS_URL]) if (!peekApi(url)) void loadApi(url);
      if (hasGroups && !peekApi('/api/groups')) void loadApi('/api/groups');
      // 홈은 bootstrap이 카테고리를 채운다
      const store = useCategoryStore.getState();
      if (!isHome && store.categories.length === 0 && !store.isLoading) void store.fetchCategories(userId);
    }, 1500);
    // 자산·분석을 처음 열 때 그래프 자리가 오래 비지 않게
    const chartsId = window.setTimeout(preloadCharts, 4000);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(chartsId);
    };
  }, [userId, isHome, hasGroups]);

  // 홈이 다 뜨고 쉬는 동안, 다음에 누를 두 탭(내역·자산)의 첫 데이터를 받아 둔다. 데이터 절약 모드에선 하지 않는다
  const hasAssets = features.includes('ASSETS');
  useEffect(() => {
    if (!userId || !isHome) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const id = window.setTimeout(() => {
      void prefetchTransactions(userId);
      const url = assetReportUrl(currentMonthKey());
      if (hasAssets && !peekApi(url)) void loadApi(url);
    }, 2000);
    return () => window.clearTimeout(id);
  }, [userId, isHome, hasAssets]);

  // Initialize auth on mount
  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (!isAuthLoading && !userId && !isHome) router.push('/');
  }, [isAuthLoading, userId, isHome, router]);

  // 로그인이 풀렸는데 '다시 시도'만 보이던 것 — 세션을 다시 확인하고, 정말 풀렸으면 이유와 함께 첫 화면으로.
  // 시트에 적던 것이 있으면 내보내지 않는다(저장할 때 시트 안에서 알려 준다)
  useEffect(() => {
    let checking = false;
    return onSignedOut(() => {
      if (checking || document.querySelector('[role=dialog]')) return;
      checking = true;
      void fetchSession({ force: true }).then((isSignedIn) => {
        checking = false;
        if (!isSignedIn) showToast(SIGNED_OUT_ERROR, 'error');
      });
    });
  }, [fetchSession, showToast]);

  const refreshScreen = useCallback(async () => {
    // 화면이 보고 있는 것 모두와, 목록을 따로 들고 있는 전체 내역까지
    useModalStore.getState().notifyTransactionChange();
    await Promise.all([fetchSession(), isHome && refreshData()]);
  }, [fetchSession, isHome, refreshData]);

  // 날이 바뀌면 화면을 새로 그린다 — 받은 숫자가 같으면 다시 그리지 않아 '1일 후'·'오늘 20:58'이 어제 기준으로 남았다
  const [dayKey, setDayKey] = useState('');

  // 홈 화면 앱은 며칠씩 떠 있다 — 1분 넘게 숨어 있다가 돌아오거나 끊겼던 인터넷이 이어지면 숫자를 새로 받는다
  useEffect(() => {
    if (!userId) return;
    let hiddenAt = 0;
    let isBehind = false;
    // 숨은 탭은 돌아왔을 때 한 번만
    const stopListening = onOtherTab('changed', () => {
      if (document.visibilityState === 'visible') refreshScreen();
      else isBehind = true;
    });
    const followToday = () => {
      const drawn = drawnOn;
      const now = seoulTime();
      if (drawn.toDateString() === now.toDateString()) return;
      // 적던 것이 있으면 그대로 두고, 끝난 뒤 다음 차례에 바꾼다
      if (document.querySelector('[role=dialog]') || document.activeElement?.matches('input, textarea')) return;
      const shown = useAppStore.getState().currentDate;
      const wasThisMonth = shown.getFullYear() === drawn.getFullYear() && shown.getMonth() === drawn.getMonth();
      // 이번 달을 보다가 달이 바뀌었으면 새 달로
      if (wasThisMonth && now.getMonth() !== drawn.getMonth()) goToMonth(now.getFullYear(), now.getMonth());
      drawnOn = now;
      refreshScreen();
      setDayKey(now.toDateString());
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (isBehind || (hiddenAt && Date.now() - hiddenAt > 60_000)) refreshScreen();
      isBehind = false;
      followToday();
    };
    // 이 틀을 쓰지 않는 화면(설정)에서 자정을 넘기고 돌아온 때
    followToday();
    // 켜 둔 채 자정을 넘기는 때
    const timer = setInterval(followToday, 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', refreshScreen);
    return () => {
      clearInterval(timer);
      stopListening();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', refreshScreen);
    };
  }, [userId, refreshScreen, goToMonth]);

  // Check mobile on mount and resize
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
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

  if (!isAuthLoading && !userId) return null;

  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />

      <div className={APP_FRAME}>
        <Header
          userName={userName}
          userEmail={userEmail}
          currentDate={currentDate}
          onMonthSelect={goToMonth}
          onLogout={logout}
          onAdd={openTransactionModal}
          oldestDate={hasNoRecords ? thisMonth() : oldestTransactionDate}
          showDatePicker={isHome}
          isBooting={!userId}
          plan={plan}
          features={isPlanUnknown ? undefined : features}
        >
          {isBooting && !showChildren && skeleton}
          {requiredFeature && !isBooting && isPlanUnknown && <LoadError message="요금제를 확인하지 못했습니다" onRetry={refetchPlan} />}
          {isLocked && requiredFeature && <LockedFeature feature={requiredFeature} />}
          {showChildren && <Fragment key={dayKey}>{children}</Fragment>}
        </Header>

        <Footer />
      </div>

      <BottomNav
        features={isBooting || isPlanUnknown ? undefined : features}
        plan={plan}
        userName={userName}
        userEmail={userEmail}
        onAdd={openTransactionModal}
        onLogout={logout}
      />

      <ConnectionNotice isOutdated={isOutdated} onRetry={refreshScreen} />
      <PullToRefresh onRefresh={refreshScreen} />

      {userId && (
        <>
          {mountTransactionModal && <TransactionModal
            isOpen={isTransactionModalOpen}
            onClose={useModalStore.getState().closeTransactionModal}
            onSubmit={handleSubmitTransaction}
            categories={categories}
            userId={userId}
            isSubmitting={isSubmitting}
            preset={preset}
          />}

          {mountEditModal && <EditTransactionModal
            isOpen={isEditModalOpen}
            transaction={editingTransaction}
            onClose={useModalStore.getState().closeEditModal}
            onSubmit={handleEditTransaction}
            onDelete={openDeleteConfirm}
            categories={categories}
            userId={userId}
            isSubmitting={isSubmitting}
          />}

          {mountDeleteConfirm && <DeleteConfirmModal
            isOpen={isDeleteConfirmOpen}
            onClose={useModalStore.getState().closeDeleteConfirm}
            onConfirm={handleDeleteTransaction}
            isSubmitting={isSubmitting}
          />}

          {mountSavingsModal && <EditSavingsTransactionModal
            isOpen={isSavingsTransactionModalOpen}
            transaction={editingTransaction}
            onClose={useModalStore.getState().closeSavingsTransactionModal}
            onSave={handleEditTransaction}
            onDelete={handleDeleteSavingsTransaction}
            isSubmitting={isSubmitting}
          />}
        </>
      )}
    </>
  );
}

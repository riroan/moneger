'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { useToast } from '@/contexts/ToastContext';
import { useLogout } from '@/hooks/useLogout';
import { useSignedOutNotice } from '@/hooks/useSignedOutNotice';
import { useBodyScrollLock, usePlan } from '@/hooks';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Category, Budget } from '@/types';
import { CATEGORY_LIMITS } from '@/lib/constants';
import Footer from '@/components/layout/Footer';
import Header, { APP_FRAME } from '@/components/layout/Header';
import BottomNav from '@/components/layout/BottomNav';
import { useModalStore, useCategoryStore } from '@/stores';
import { CATEGORIES_URL } from '@/stores/useCategoryStore';
import { useFollowChanges } from '@/hooks/useFollowChanges';
import { peekApi, refreshMountedApi, useApi, settle } from '@/lib/client/api';
import { AccountTab, CategoryTab, BudgetTab } from '@/components/settings';
import type { CategoryFormData } from '@/components/settings';
import { LoadError, PageBar, PageSkeleton, Segmented } from '@/components/common';
import { saveItem, send, unwrap } from '@/lib/client/post-once';
import type { PastSpending } from '@/lib/utils/past-spending';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';
import { MONTH_KEY } from '@/lib/utils/month-key';
import { seoulTime } from '@moneger/shared';

const CategoryFormModal = lazyClient(() => import('@/components/settings/CategoryFormModal'));
const ConfirmModal = lazyClient(() => import('@/components/settings/ConfirmModal'));
const BudgetEditModal = lazyClient(() => import('@/components/settings/BudgetEditModal'));
const DeleteAccountModal = lazyClient(() => import('@/components/settings/DeleteAccountModal'));

type SettingTab = 'account' | 'category' | 'budget';


const SETTINGS_TABS = [
  { value: 'account', label: '계정' },
  { value: 'category', label: '카테고리' },
  { value: 'budget', label: '예산' },
] as const;

/** '2026-11' → 그 달 1일. 없거나 틀리면 이번 달 */
function monthFrom(value: string | null): Date {
  const [year, month] = MONTH_KEY.test(value ?? '') ? value!.split('-').map(Number) : [];
  const now = seoulTime();
  return year && month ? new Date(year, month - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
}

export default function SettingsRoutePage() {
  return (
    // 미리 만드는 HTML에는 주소의 ?tab=이 없다 — 그동안은 첫 탭을 고른 뼈대가 자리를 지킨다
    <Suspense fallback={<SettingsPage tab={null} month={null} />}>
      <SettingsFromUrl />
    </Suspense>
  );
}

function SettingsFromUrl() {
  const params = useSearchParams();
  return <SettingsPage tab={params.get('tab')} month={params.get('month')} />;
}

function followChanges() {
  refreshMountedApi();
  void useCategoryStore.getState().refreshCategories();
}

function SettingsPage({ tab, month }: { tab: string | null; month: string | null }) {
  usePreload([CategoryFormModal, ConfirmModal, BudgetEditModal, DeleteAccountModal]);
  const router = useRouter();
  const { showToast } = useToast();
  const { userId, userName, userEmail, isLoading, fetchSession } = useAuthStore();
  const logout = useLogout();
  const { plan, features, isUnknown: isPlanUnknown } = usePlan(userId);
  // 고른 탭은 주소에 둔다 — 새로고침해도 그대로이고, 홈의 예산 막대와 메뉴가 바로 연다
  const activeTab: SettingTab = SETTINGS_TABS.find((t) => t.value === tab)?.value ?? 'account';
  const setActiveTab = (next: SettingTab) => {
    void leaveDialogGuard().then(() => window.history.replaceState(null, '', next === 'account' ? '/settings' : `/settings?tab=${next}`));
  };

  // 카테고리 관리
  const {
    data: categories = [],
    isLoading: isLoadingCategories,
    error: categoriesError,
    refetch: refetchCategories,
  } = useApi<Category[]>(userId ? CATEGORIES_URL : null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryModalMode, setCategoryModalMode] = useState<'add' | 'edit'>('add');
  const [categoryModalType, setCategoryModalType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isDeleteCategoryConfirmOpen, setIsDeleteCategoryConfirmOpen] = useState(false);
  // 지우려는 카테고리로 매달 적히는 고정비
  const { data: recurring } = useApi<{ description: string; category: { id: string } | null }[]>(
    isDeleteCategoryConfirmOpen && features?.includes('RECURRING') ? '/api/recurring' : null
  );
  const usedBy = (recurring ?? []).filter((expense) => expense.category?.id === editingCategory?.id);
  const stillUsedBy = usedBy.length > 0 && `'${usedBy[0].description}'${usedBy.length > 1 ? ` 외 ${usedBy.length - 1}건` : ''}`;

  // 계정 삭제 상태
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);

  // 프로필 메뉴 상태

  // 예산 관리 상태
  const [budgetDate, setBudgetDate] = useState(() => monthFrom(month));
  const isBudgetTab = !!userId && activeTab === 'budget';
  const {
    data: budgets = [],
    isLoading: isLoadingMonthBudgets,
    error: budgetsError,
    refetch: refetchBudgets,
  } = useApi<Budget[]>(isBudgetTab ? `/api/budgets?year=${budgetDate.getFullYear()}&month=${budgetDate.getMonth() + 1}` : null);
  const {
    data: defaultBudget,
    isLoading: isLoadingDefaultBudget,
    error: defaultBudgetError,
    refetch: refetchDefaultBudget,
  } = useApi<{ amount: number | null }>(isBudgetTab ? '/api/budgets?scope=default' : null);
  const defaultExpenseBudget = defaultBudget?.amount ?? null;
  const isLoadingBudgets = isLoadingMonthBudgets || isLoadingDefaultBudget;
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isTotalBudgetModalOpen, setIsTotalBudgetModalOpen] = useState(false);
  const [isDefaultBudgetModalOpen, setIsDefaultBudgetModalOpen] = useState(false);
  const [editingBudgetCategory, setEditingBudgetCategory] = useState<Category | null>(null);
  const { data: oldest } = useApi<{ year: number | null; month: number | null }>(isBudgetTab ? '/api/transactions/oldest-date' : null);
  const { data: pastSpending } = useApi<PastSpending>(isBudgetTab ? '/api/budgets/spending' : null);
  // 하나도 적지 않은 사람은 이번 달부터. 아직 모르면 막지 않는다
  const now = seoulTime();
  const oldestTransactionDate = oldest ? { year: oldest.year ?? now.getFullYear(), month: oldest.month ?? now.getMonth() + 1 } : null;

  // 인증 확인. 켜 둔 채 풀려도 내보낸다
  useSignedOutNotice();
  useEffect(() => {
    void fetchSession();
  }, [fetchSession]);
  useFollowChanges(followChanges, !!userId);
  useEffect(() => {
    if (isLoading || userId) return;
    // push면 '뒤로'가 이 화면으로 돌아와 또 내보내진다
    void leaveDialogGuard().then(() => router.replace('/login'));
  }, [isLoading, userId, router]);

  // 모달이 열렸을 때 body 스크롤 비활성화
  useBodyScrollLock(
    isCategoryModalOpen ||
    isDeleteCategoryConfirmOpen ||
    isDeleteAccountModalOpen ||
    isBudgetModalOpen ||
    isTotalBudgetModalOpen ||
    isDefaultBudgetModalOpen
  );

  // 내역 추가 시트는 MainLayout에 있다 — 홈으로 가면서 연다
  const handleAddTransaction = () => {
    useModalStore.getState().openTransactionModal();
    router.push('/');
  };

  // 카테고리 모달 열기
  const handleOpenAddCategoryModal = (type: 'INCOME' | 'EXPENSE') => {
    setCategoryModalMode('add');
    setCategoryModalType(type);
    setEditingCategory(null);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategoryModal = (category: Category) => {
    setCategoryModalMode('edit');
    setCategoryModalType(category.type);
    setEditingCategory(category);
    setIsCategoryModalOpen(true);
  };

  // 내역 추가 시트와 필터가 쓰는 목록도 같이 바꾼다 — 전에는 새로고침해야 새 카테고리가 보였다
  const reloadCategories = async () => {
    await refetchCategories();
    const latest = peekApi<Category[]>(CATEGORIES_URL);
    if (latest) useCategoryStore.getState().setCategories(latest);
  };

  // 카테고리 추가/수정
  const handleCategorySubmit = async (data: CategoryFormData) => {
    if (!userId) return;

    const defaultBudgetAmount = data.type === 'EXPENSE' && data.defaultBudget
      ? parseInt(data.defaultBudget, 10)
      : null;

    if (categoryModalMode === 'add') {
      // 카테고리 개수 제한
      const currentTypeCategories = categories.filter(c => c.type === data.type);
      if (currentTypeCategories.length >= CATEGORY_LIMITS.MAX_PER_TYPE) {
        throw new Error(`${data.type === 'INCOME' ? '수입' : '지출'} 카테고리는 최대 ${CATEGORY_LIMITS.MAX_PER_TYPE}개까지만 추가할 수 있습니다`);
      }

      await unwrap(await send('/api/categories', 'POST', {
        name: data.name,
        type: data.type,
        icon: data.icon,
        color: data.color,
        defaultBudget: defaultBudgetAmount,
      }));
    } else if (editingCategory) {
      await unwrap(await saveItem('/api/categories', editingCategory, {
        name: data.name,
        icon: data.icon,
        color: data.color,
        defaultBudget: defaultBudgetAmount,
      }));
    }

    await settle(reloadCategories());
  };

  // 카테고리 삭제
  const handleDeleteCategory = async (id: string) => {
    await unwrap(await send(`/api/categories/${id}`, 'DELETE'));
    showToast('카테고리를 삭제했습니다', 'success');
    await settle(reloadCategories());
    setIsDeleteCategoryConfirmOpen(false);
    setIsCategoryModalOpen(false);
    setEditingCategory(null);
  };

  // 예산 모달 열기
  const openBudgetModal = (category: Category) => {
    setEditingBudgetCategory(category);
    setIsBudgetModalOpen(true);
  };

  // 예산 저장
  const handleSaveBudget = async (amount: number, everyMonth: boolean) => {
    if (!userId || !editingBudgetCategory) return;

    await unwrap(await send('/api/budgets', 'POST', {
      categoryId: editingBudgetCategory.id,
      amount,
      everyMonth,
      year: budgetDate.getFullYear(),
      month: budgetDate.getMonth() + 1,
    }));
    await settle(Promise.all([refetchBudgets(), everyMonth && reloadCategories()]));
  };

  const handleDeleteBudget = async () => {
    if (!userId || !editingBudgetCategory) return;

    await unwrap(await send(
      `/api/budgets?categoryId=${editingBudgetCategory.id}&year=${budgetDate.getFullYear()}&month=${budgetDate.getMonth() + 1}`,
      'DELETE'
    ));
    await settle(refetchBudgets());
  };

  const handleSaveTotalBudget = async (amount: number) => {
    if (!userId) return;

    await unwrap(await send('/api/budgets', 'POST', {
      categoryId: null,
      amount,
      year: budgetDate.getFullYear(),
      month: budgetDate.getMonth() + 1,
    }));
    await settle(refetchBudgets());
  };

  const handleDeleteTotalBudget = async () => {
    if (!userId) return;

    await unwrap(await send(
      `/api/budgets?scope=total&year=${budgetDate.getFullYear()}&month=${budgetDate.getMonth() + 1}`,
      'DELETE'
    ));
    await settle(refetchBudgets());
  };

  const handleSaveDefaultBudget = async (amount: number) => {
    if (!userId) return;

    await unwrap(await send('/api/budgets', 'POST', {
      scope: 'default',
      amount,
    }));
    await settle(refetchDefaultBudget());
  };

  const handleDeleteDefaultBudget = async () => {
    if (!userId) return;

    await unwrap(await send(`/api/budgets?scope=default`, 'DELETE'));
    await settle(refetchDefaultBudget());
  };

  // 세션을 확인하는 동안에도 머리글·탭·하단 바는 제자리에 — 첫 HTML부터 보인다
  const isBooting = isLoading || !userId;

  // 못 받아 온 것을 '카테고리 없음'·'예산 미설정'으로 보여 주지 않는다
  const loadError =
    activeTab === 'account' ? null
      : (categories.length === 0 && categoriesError)
        || (activeTab === 'budget' && ((budgets.length === 0 && budgetsError) || (!defaultBudget && defaultBudgetError)))
        || null;
  const retryLoad = () => {
    void refetchCategories();
    if (activeTab === 'budget') {
      void refetchBudgets();
      void refetchDefaultBudget();
    }
  };

  const getBudgetForCategory = (categoryId: string) => {
    return budgets.find(b => b.categoryId === categoryId);
  };

  const getTotalBudget = () => {
    return budgets.find(b => b.categoryId == null);
  };

  const getCategoryBudgetTotal = () => {
    return categories
      .filter(category => category.type === 'EXPENSE')
      .reduce((sum, category) => {
        const budget = getBudgetForCategory(category.id);
        return sum + (budget?.amount ?? category.defaultBudget ?? 0);
      }, 0);
  };

  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />

      <div className={APP_FRAME}>
        <Header
          userName={userName}
          userEmail={userEmail}
          onLogout={logout}
          onAdd={handleAddTransaction}
          showDatePicker={false}
          isBooting={!userId}
          plan={plan}
          features={isPlanUnknown ? undefined : features}
        >
          <PageBar title="설정">
            <Segmented label="설정 종류" options={SETTINGS_TABS} value={activeTab} onChange={setActiveTab} className="flex-1 lg:max-w-md" />
          </PageBar>

          {/* Content */}
          <div className="animate-[fadeIn_0.2s_ease-out]">
            {isBooting && <PageSkeleton />}

            {activeTab === 'account' && !isBooting && (
              <AccountTab
                userName={userName}
                userEmail={userEmail}
                userId={userId}
                onDeleteAccountOpen={() => setIsDeleteAccountModalOpen(true)}
              />
            )}

            {loadError && !isBooting && <LoadError message={loadError} onRetry={retryLoad} />}

            {activeTab === 'category' && !isBooting && !loadError && (
              <CategoryTab
                categories={categories}
                isLoading={isLoadingCategories}
                onAddCategory={handleOpenAddCategoryModal}
                onEditCategory={handleOpenEditCategoryModal}
              />
            )}

            {activeTab === 'budget' && !isBooting && !loadError && (
              <BudgetTab
                categories={categories}
                budgets={budgets}
                defaultExpenseBudget={defaultExpenseBudget}
                isLoadingCategories={isLoadingCategories}
                isLoadingBudgets={isLoadingBudgets}
                budgetDate={budgetDate}
                oldestTransactionDate={oldestTransactionDate}
                onBudgetDateChange={setBudgetDate}
                onOpenTotalBudgetModal={() => setIsTotalBudgetModalOpen(true)}
                onOpenDefaultBudgetModal={() => setIsDefaultBudgetModalOpen(true)}
                onOpenBudgetModal={openBudgetModal}
              />
            )}
          </div>
        </Header>

        <Footer />
      </div>

      <BottomNav
        features={isBooting || isPlanUnknown ? undefined : features}
        plan={plan}
        userName={userName}
        userEmail={userEmail}
        onAdd={handleAddTransaction}
        onLogout={logout}
      />

      {/* Category Form Modal */}
      {isCategoryModalOpen && (
        <CategoryFormModal
          mode={categoryModalMode}
          initialCategory={editingCategory}
          initialType={categoryModalType}
          onClose={() => {
            setIsCategoryModalOpen(false);
            setEditingCategory(null);
          }}
          onSubmit={handleCategorySubmit}
          onDelete={() => setIsDeleteCategoryConfirmOpen(true)}
          isConfirmOpen={isDeleteCategoryConfirmOpen}
        />
      )}

      {/* Delete Category Confirmation Modal */}
      {isDeleteCategoryConfirmOpen && editingCategory && (
        <ConfirmModal
          title={`'${editingCategory.name}' 카테고리를 삭제할까요?`}
          message={`지금까지의 내역은 이 이름으로 그대로 남고, 예산은 사라집니다.${stillUsedBy ? ` 고정비 ${stillUsedBy}도 계속 이 이름으로 적힙니다.` : ''} 같은 이름으로 다시 만들면 내역이 다시 이어집니다.`}
          failure="카테고리를 삭제하지 못했습니다"
          onConfirm={() => handleDeleteCategory(editingCategory.id)}
          onCancel={() => setIsDeleteCategoryConfirmOpen(false)}
        />
      )}

      {/* Budget Edit Modal */}
      {isBudgetModalOpen && (
        <BudgetEditModal
          category={editingBudgetCategory}
          budgetDate={budgetDate}
          pastSpending={pastSpending}
          initialAmount={editingBudgetCategory ? getBudgetForCategory(editingBudgetCategory.id)?.amount : undefined}
          hasOverride={editingBudgetCategory ? getBudgetForCategory(editingBudgetCategory.id) != null : false}
          onClose={() => {
            setIsBudgetModalOpen(false);
            setEditingBudgetCategory(null);
          }}
          onSave={handleSaveBudget}
          onDelete={handleDeleteBudget}
        />
      )}

      {isTotalBudgetModalOpen && (
        <BudgetEditModal
          mode="total"
          category={null}
          budgetDate={budgetDate}
          pastSpending={pastSpending}
          initialAmount={getTotalBudget()?.amount}
          hasOverride={getTotalBudget() != null}
          fallbackAmount={defaultExpenseBudget != null && defaultExpenseBudget > 0 ? defaultExpenseBudget : getCategoryBudgetTotal()}
          fallbackLabel={defaultExpenseBudget != null && defaultExpenseBudget > 0 ? '기본 예산' : '카테고리 합산'}
          onClose={() => setIsTotalBudgetModalOpen(false)}
          onSave={handleSaveTotalBudget}
          onDelete={handleDeleteTotalBudget}
        />
      )}

      {isDefaultBudgetModalOpen && (
        <BudgetEditModal
          mode="defaultTotal"
          category={null}
          budgetDate={budgetDate}
          pastSpending={pastSpending}
          initialAmount={defaultExpenseBudget ?? undefined}
          hasOverride={defaultExpenseBudget != null && defaultExpenseBudget > 0}
          fallbackAmount={getCategoryBudgetTotal()}
          fallbackLabel="카테고리 합산"
          onClose={() => setIsDefaultBudgetModalOpen(false)}
          onSave={handleSaveDefaultBudget}
          onDelete={handleDeleteDefaultBudget}
        />
      )}

      {/* Delete Account Modal */}
      {isDeleteAccountModalOpen && <DeleteAccountModal onClose={() => setIsDeleteAccountModalOpen(false)} />}
    </>
  );
}

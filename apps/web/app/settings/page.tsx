'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { useToast } from '@/contexts/ToastContext';
import { useBodyScrollLock, usePlan } from '@/hooks';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Category, Budget } from '@/types';
import { CATEGORY_LIMITS } from '@/lib/constants';
import {
  MdAccountBalanceWallet,
  MdCategory,
  MdPerson,
} from 'react-icons/md';
import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import BottomNav from '@/components/layout/BottomNav';
import { useModalStore, useCategoryStore } from '@/stores';
import { peekApi, useApi } from '@/lib/client/api';
import { AccountTab, CategoryTab, BudgetTab } from '@/components/settings';
import type { CategoryFormData } from '@/components/settings';
import { LoadError, PageSkeleton, Segmented } from '@/components/common';
import { errorText } from '@/lib/client/error-text';

const CategoryFormModal = lazyClient(() => import('@/components/settings/CategoryFormModal'));
const ConfirmModal = lazyClient(() => import('@/components/settings/ConfirmModal'));
const BudgetEditModal = lazyClient(() => import('@/components/settings/BudgetEditModal'));
const DeleteAccountModal = lazyClient(() => import('@/components/settings/DeleteAccountModal'));

type SettingTab = 'account' | 'category' | 'budget';

const CATEGORIES_URL = '/api/categories';

const SETTINGS_TABS = [
  { value: 'account', label: '계정' },
  { value: 'category', label: '카테고리' },
  { value: 'budget', label: '예산' },
] as const;

export default function SettingsPage() {
  usePreload([CategoryFormModal, ConfirmModal, BudgetEditModal, DeleteAccountModal]);
  const router = useRouter();
  const { showToast } = useToast();
  const { userId, userName, userEmail, isLoading, fetchSession, logout } = useAuthStore();
  const { plan, features } = usePlan(userId);
  const [activeTab, setActiveTab] = useState<SettingTab>('account');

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
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 계정 삭제 상태
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);

  // 프로필 메뉴 상태

  // 예산 관리 상태
  const [budgetDate, setBudgetDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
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
  const oldestTransactionDate = oldest?.year && oldest.month ? { year: oldest.year, month: oldest.month } : null;

  // 인증 확인
  useEffect(() => {
    fetchSession().then((ok) => {
      if (!ok) router.push('/login');
    });
  }, [fetchSession, router]);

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

  const handleLogout = async () => {
    await logout();
    router.push('/login');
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

      const response = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name,
          type: data.type,
          icon: data.icon,
          color: data.color,
          defaultBudget: defaultBudgetAmount,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(errorText(result.error, '카테고리 추가에 실패했습니다'));
      }
    } else if (editingCategory) {
      const response = await fetch(`/api/categories/${editingCategory.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name,
          icon: data.icon,
          color: data.color,
          defaultBudget: defaultBudgetAmount,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(errorText(result.error, '카테고리 수정에 실패했습니다'));
      }
    }

    await reloadCategories();
  };

  // 카테고리 삭제
  const handleDeleteCategory = async () => {
    if (!userId || !editingCategory) return;

    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/categories/${editingCategory.id}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(errorText(data.error, '카테고리 삭제에 실패했습니다'));
      }

      setIsDeleteCategoryConfirmOpen(false);
      setIsCategoryModalOpen(false);
      setEditingCategory(null);

      await reloadCategories();
    } catch (error) {
      console.error('Failed to delete category:', error instanceof Error ? error.message : 'Unknown error');
      showToast(errorText(error, '카테고리 삭제에 실패했습니다'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 예산 모달 열기
  const openBudgetModal = (category: Category) => {
    setEditingBudgetCategory(category);
    setIsBudgetModalOpen(true);
  };

  // 예산 저장
  const handleSaveBudget = async (amount: number) => {
    if (!userId || !editingBudgetCategory) return;

    const response = await fetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: editingBudgetCategory.id,
        amount,
        year: budgetDate.getFullYear(),
        month: budgetDate.getMonth() + 1,
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '예산을 저장하지 못했습니다'));
    }
    await refetchBudgets();
  };

  const handleDeleteBudget = async () => {
    if (!userId || !editingBudgetCategory) return;

    const response = await fetch(
      `/api/budgets?categoryId=${editingBudgetCategory.id}&year=${budgetDate.getFullYear()}&month=${budgetDate.getMonth() + 1}`,
      { method: 'DELETE' }
    );

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '예산 삭제에 실패했습니다'));
    }

    await refetchBudgets();
  };

  const handleSaveTotalBudget = async (amount: number) => {
    if (!userId) return;

    const response = await fetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: null,
        amount,
        year: budgetDate.getFullYear(),
        month: budgetDate.getMonth() + 1,
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '소비 예산을 저장하지 못했습니다'));
    }
    await refetchBudgets();
  };

  const handleDeleteTotalBudget = async () => {
    if (!userId) return;

    const response = await fetch(
      `/api/budgets?scope=total&year=${budgetDate.getFullYear()}&month=${budgetDate.getMonth() + 1}`,
      { method: 'DELETE' }
    );

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '소비 예산 삭제에 실패했습니다'));
    }

    await refetchBudgets();
  };

  const handleSaveDefaultBudget = async (amount: number) => {
    if (!userId) return;

    const response = await fetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'default',
        amount,
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '기본 소비예산 저장에 실패했습니다'));
    }

    await refetchDefaultBudget();
  };

  const handleDeleteDefaultBudget = async () => {
    if (!userId) return;

    const response = await fetch(`/api/budgets?scope=default`, {
      method: 'DELETE',
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(errorText(data.error, '기본 소비예산 삭제에 실패했습니다'));
    }

    await refetchDefaultBudget();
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

      <div className="relative z-10 max-w-[1400px] mx-auto p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-4">
        <Header
          userName={userName}
          userEmail={userEmail}
          onLogout={handleLogout}
          onAdd={handleAddTransaction}
          showDatePicker={false}
          isBooting={!userId}
          plan={plan}
          features={features}
        />

        {/* Main Content with Sidebar */}
        <main className="flex flex-col md:flex-row gap-4 md:gap-8">
          {/* Mobile Tab Bar */}
          <div className="md:hidden">
            <Segmented label="설정 종류" options={SETTINGS_TABS} value={activeTab} onChange={setActiveTab} />
          </div>

          {/* Desktop Sidebar */}
          <aside className="hidden md:block md:w-64 flex-shrink-0">
            <nav className="bg-bg-card border border-[var(--border)] rounded-[16px] p-3">
              <button
                onClick={() => setActiveTab('account')}
                className={`w-full text-left rounded-[10px] font-medium transition-all cursor-pointer flex items-center gap-3 py-3.5 px-4 mb-2 ${
                  activeTab === 'account'
                    ? 'bg-accent-blue/20 font-semibold text-accent-blue'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-card-hover'
                }`}
              >
                <MdPerson className="text-lg" />
                계정
              </button>
              <button
                onClick={() => setActiveTab('category')}
                className={`w-full text-left rounded-[10px] font-medium transition-all cursor-pointer flex items-center gap-3 py-3.5 px-4 mb-2 ${
                  activeTab === 'category'
                    ? 'bg-accent-blue/20 font-semibold text-accent-blue'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-card-hover'
                }`}
              >
                <MdCategory className="text-lg" />
                카테고리
              </button>
              <button
                onClick={() => setActiveTab('budget')}
                className={`w-full text-left rounded-[10px] font-medium transition-all cursor-pointer flex items-center gap-3 py-3.5 px-4 ${
                  activeTab === 'budget'
                    ? 'bg-accent-blue/20 font-semibold text-accent-blue'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-card-hover'
                }`}
              >
                <MdAccountBalanceWallet className="text-lg" />
                예산
              </button>
            </nav>
          </aside>

          {/* Content */}
          <div className="min-w-0 flex-1 animate-[fadeIn_0.2s_ease-out]">
            {isBooting && <PageSkeleton heroRows={0} rows={4} />}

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
        </main>

        <Footer />
      </div>

      <BottomNav
        features={isBooting ? undefined : features}
        plan={plan}
        userName={userName}
        userEmail={userEmail}
        onAdd={handleAddTransaction}
        onLogout={handleLogout}
      />

      {/* Category Form Modal */}
      <CategoryFormModal
        isOpen={isCategoryModalOpen}
        mode={categoryModalMode}
        initialCategory={editingCategory}
        initialType={categoryModalType}
        onClose={() => {
          setIsCategoryModalOpen(false);
          setEditingCategory(null);
        }}
        onSubmit={handleCategorySubmit}
        onDelete={() => setIsDeleteCategoryConfirmOpen(true)}
      />

      {/* Delete Category Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteCategoryConfirmOpen && !!editingCategory}
        title={`'${editingCategory?.name ?? ''}' 카테고리를 삭제할까요?`}
        message="지금까지의 내역은 이 이름으로 그대로 남고, 예산은 사라집니다. 되돌릴 수 없습니다."
        confirmText="삭제"
        isLoading={isSubmitting}
        onConfirm={handleDeleteCategory}
        onCancel={() => setIsDeleteCategoryConfirmOpen(false)}
      />

      {/* Budget Edit Modal */}
      <BudgetEditModal
        isOpen={isBudgetModalOpen}
        category={editingBudgetCategory}
        budgetDate={budgetDate}
        initialAmount={editingBudgetCategory ? getBudgetForCategory(editingBudgetCategory.id)?.amount : undefined}
        hasOverride={editingBudgetCategory ? getBudgetForCategory(editingBudgetCategory.id) != null : false}
        onClose={() => {
          setIsBudgetModalOpen(false);
          setEditingBudgetCategory(null);
        }}
        onSave={handleSaveBudget}
        onDelete={handleDeleteBudget}
      />

      <BudgetEditModal
        isOpen={isTotalBudgetModalOpen}
        mode="total"
        category={null}
        budgetDate={budgetDate}
        initialAmount={getTotalBudget()?.amount}
        hasOverride={getTotalBudget() != null}
        fallbackAmount={defaultExpenseBudget != null && defaultExpenseBudget > 0 ? defaultExpenseBudget : getCategoryBudgetTotal()}
        fallbackLabel={defaultExpenseBudget != null && defaultExpenseBudget > 0 ? '기본 소비예산' : '카테고리 합산'}
        onClose={() => setIsTotalBudgetModalOpen(false)}
        onSave={handleSaveTotalBudget}
        onDelete={handleDeleteTotalBudget}
      />

      <BudgetEditModal
        isOpen={isDefaultBudgetModalOpen}
        mode="defaultTotal"
        category={null}
        budgetDate={budgetDate}
        initialAmount={defaultExpenseBudget ?? undefined}
        hasOverride={defaultExpenseBudget != null && defaultExpenseBudget > 0}
        fallbackAmount={getCategoryBudgetTotal()}
        fallbackLabel="카테고리 합산"
        onClose={() => setIsDefaultBudgetModalOpen(false)}
        onSave={handleSaveDefaultBudget}
        onDelete={handleDeleteDefaultBudget}
      />

      {/* Delete Account Modal */}
      {userId && (
        <DeleteAccountModal
          isOpen={isDeleteAccountModalOpen}
          userId={userId}
          onClose={() => setIsDeleteAccountModalOpen(false)}
        />
      )}
    </>
  );
}

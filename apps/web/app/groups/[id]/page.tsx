'use client';

import { useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, useModalStore } from '@/stores';
import { ListSkeleton, LoadError, PageSkeleton, StatRows } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { useGroupTransactions } from '@/hooks/useGroupTransactions';
import { useMutate } from '@/hooks/useMutate';
import { formatSignedCurrency } from '@moneger/shared';
import ConfirmModal from '@/components/settings/ConfirmModal';
import MainLayout from '@/components/layout/MainLayout';
import TransactionItem from '@/components/transactions/TransactionItem';
import { formatNumber } from '@/utils/formatters';
import { MdArrowBack, MdEdit, MdDelete, MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import type { TransactionWithCategory } from '@/types';

const GroupFormSheet = lazyClient(() => import('@/components/groups/GroupFormSheet'));

const GROUP_ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  folder: MdFolder,
  travel: MdFlight,
  home: MdHome,
  celebration: MdCelebration,
  work: MdWork,
  school: MdSchool,
  shopping: MdShoppingBag,
  health: MdFavorite,
};

interface GroupDetail {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
}

export default function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  usePreload([GroupFormSheet]);
  const { id } = use(params);
  const router = useRouter();
  const userId = useAuthStore((state) => state.userId);
  const mutate = useMutate();
  const { openEditModal, openSavingsTransactionModal } = useModalStore();
  const { data: group, isLoading, error, refetch } = useApi<GroupDetail>(userId ? `/api/groups/${id}` : null);
  const { transactions, isLoading: isLoadingTransactions, isLoadingMore, refetch: refetchTransactions, loadMore } =
    useGroupTransactions(userId ? id : null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  const handleEditGroup = async (groupData: { id: string; name: string; description?: string; icon?: string; color?: string }) => {
    const saved = await mutate(`/api/groups/${groupData.id}`, 'PATCH', groupData, '그룹을 수정하지 못했습니다');
    if (saved) await refetch();
    return saved;
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (await mutate(`/api/groups/${groupId}`, 'DELETE', undefined, '그룹을 삭제하지 못했습니다')) router.push('/groups');
  };

  if (!group) {
    return (
      <MainLayout requiredFeature="GROUPS">
        {!userId || isLoading ? (
          <PageSkeleton />
        ) : (
          <LoadError
            message={error ?? ''}
            onRetry={() => {
              void refetch();
              void refetchTransactions();
            }}
          />
        )}
      </MainLayout>
    );
  }

  const IconComponent = GROUP_ICON_MAP[group.icon || 'folder'] || MdFolder;

  return (
    <MainLayout requiredFeature="GROUPS">
      <div className="animate-[fadeIn_0.2s_ease-out]">
        {/* 헤더 */}
        <div className="flex items-center gap-3 mb-4">
          <button aria-label="그룹 목록으로"
            onClick={() => router.push('/groups')}
            className="tap-target hidden sm:flex w-9 h-9 rounded-xl bg-bg-card border border-[var(--border)] items-center justify-center cursor-pointer hover:bg-bg-card-hover transition-colors"
          >
            <MdArrowBack className="text-lg text-text-secondary" />
          </button>

          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: group.color ? `${group.color}20` : 'rgba(99, 102, 241, 0.15)' }}
          >
            <IconComponent className="text-xl" style={{ color: group.color || '#6366F1' }} />
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-text-primary break-words">{group.name}</h1>
            {group.description && (
              <p className="text-xs text-text-muted [overflow-wrap:anywhere]">{group.description}</p>
            )}
          </div>

          <div className="flex gap-2">
            <button aria-label="그룹 수정"
              onClick={() => setIsEditModalOpen(true)}
              className="tap-target w-9 h-9 rounded-xl bg-bg-card border border-[var(--border)] flex items-center justify-center cursor-pointer hover:bg-bg-card-hover transition-colors"
            >
              <MdEdit className="text-lg text-text-secondary" />
            </button>
            <button aria-label="그룹 삭제"
              onClick={() => setShowDeleteConfirm(true)}
              className="tap-target w-9 h-9 rounded-xl bg-bg-card border border-[var(--border)] flex items-center justify-center cursor-pointer hover:bg-accent-coral/20 transition-colors"
            >
              <MdDelete className="text-lg text-text-secondary" />
            </button>
          </div>
        </div>

        <div className="mb-4 rounded-[16px] border border-[var(--border)] bg-bg-card px-4 py-1.5 sm:rounded-[20px] sm:py-4">
          <StatRows
            items={[
              ...(group.totalIncome > 0
                ? [{ label: '수입', value: `₩${formatNumber(group.totalIncome)}`, tone: 'text-accent-mint' }]
                : []),
              { label: '지출', value: `₩${formatNumber(group.totalExpense)}`, tone: 'text-accent-coral' },
              ...(group.totalIncome > 0 ? [{ label: '합계', value: formatSignedCurrency(group.netAmount) }] : []),
            ]}
          />
        </div>

        {/* 거래 내역 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
          <h2 className="text-base sm:text-lg font-semibold mb-4">
            거래 내역 <span className="text-text-muted font-normal text-sm">({group.transactionCount}건)</span>
          </h2>

          {isLoadingTransactions ? (
            <ListSkeleton rows={5} />
          ) : transactions.length > 0 ? (
            <div className="flex flex-col divide-y divide-[var(--border)]">
              {transactions.map((tx) => (
                <TransactionItem
                  key={tx.id}
                  transaction={tx}
                  onClick={() => handleTransactionClick(tx)}
                />
              ))}
              {group.transactionCount > transactions.length && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className="min-h-11 text-sm text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLoadingMore ? '불러오는 중...' : `더 보기 (${transactions.length}/${group.transactionCount})`}
                </button>
              )}
            </div>
          ) : (
            <div className="text-center text-text-muted py-8 text-sm">
              이 그룹에 연결된 거래가 없습니다
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title={`'${group.name}' 그룹을 삭제할까요?`}
        message="거래 내역은 그대로 남고 그룹 표시만 사라집니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onConfirm={async () => {
          setIsDeleting(true);
          await handleDeleteGroup(group.id);
          setIsDeleting(false);
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      {/* 수정 모달 */}
      {isEditModalOpen && group && (
        <GroupFormSheet
          group={group}
          onClose={() => setIsEditModalOpen(false)}
          onSave={(form) => handleEditGroup({ id: group.id, ...form })}
        />
      )}
    </MainLayout>
  );
}

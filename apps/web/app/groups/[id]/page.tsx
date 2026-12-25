'use client';

import { useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, useModalStore } from '@/stores';
import { CARD, EmptyState, LoadError, PageColumns, PageSkeleton } from '@/components/common';
import { refreshMountedApi, useApi, settle } from '@/lib/client/api';
import { GroupHero, GroupTransactions } from '@/components/groups/GroupCards';
import { useGroupTransactions } from '@/hooks/useGroupTransactions';
import { useToast } from '@/contexts/ToastContext';
import { send, unwrap } from '@/lib/client/post-once';
import { GONE_ERROR } from '@/lib/client/error-text';
import ConfirmModal from '@/components/settings/ConfirmModal';
import MainLayout from '@/components/layout/MainLayout';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import type { TransactionWithCategory } from '@/types';

const GroupFormSheet = lazyClient(() => import('@/components/groups/GroupFormSheet'));
const PickTransactionsSheet = lazyClient(() => import('@/components/groups/PickTransactionsSheet'));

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
  usePreload([GroupFormSheet, PickTransactionsSheet]);
  const { id } = use(params);
  const router = useRouter();
  const userId = useAuthStore((state) => state.userId);
  const { showToast } = useToast();
  const { openEditModal, openSavingsTransactionModal, openTransactionModalWith } = useModalStore();
  const { data: group, isLoading, error, refetch } = useApi<GroupDetail>(userId ? `/api/groups/${id}` : null);
  const { transactions, isLoading: isLoadingTransactions, isLoadingMore, error: listError, refetch: refetchTransactions, loadMore } =
    useGroupTransactions(userId ? id : null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPickOpen, setIsPickOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  const addHere = () => openTransactionModalWith({ groupId: id });

  const handleEditGroup = async (groupData: { id: string; name: string; description?: string; icon?: string; color?: string }) => {
    await unwrap(await send(`/api/groups/${groupData.id}`, 'PATCH', groupData));
    await settle(refetch());
  };

  const handleDeleteGroup = async (groupId: string) => {
    await unwrap(await send(`/api/groups/${groupId}`, 'DELETE'));
    showToast('그룹을 삭제했습니다', 'success');
    // 지운 그룹의 화면을 방문 기록에 남기지 않는다
    setShowDeleteConfirm(false);
    await leaveDialogGuard();
    router.replace('/groups');
  };

  if (!group) {
    return (
      <MainLayout requiredFeature="GROUPS">
        {!userId || isLoading ? (
          <PageSkeleton />
        ) : error === GONE_ERROR ? (
          // 다른 기기에서 지웠거나 오래된 링크. 다시 시도해도 나오지 않는다
          <div className={CARD}>
            <EmptyState title="없는 그룹입니다" action={{ label: '그룹 목록 보기', href: '/groups' }}>
              이미 삭제했거나 주소가 바뀐 그룹입니다
            </EmptyState>
          </div>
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

  return (
    <MainLayout requiredFeature="GROUPS">
      <div className="animate-[fadeIn_0.2s_ease-out]">
        <PageColumns
          summary={<GroupHero as="h1" group={group} onEdit={() => setIsEditModalOpen(true)} onDelete={() => setShowDeleteConfirm(true)} />}
        >
          <GroupTransactions
            group={group}
            transactions={transactions}
            isLoading={isLoadingTransactions}
            isLoadingMore={isLoadingMore}
            error={listError && <LoadError inCard message={listError} onRetry={refetchTransactions} />}
            onLoadMore={loadMore}
            onPick={() => setIsPickOpen(true)}
            onAdd={addHere}
            onOpen={handleTransactionClick}
          />
        </PageColumns>
      </div>

      {showDeleteConfirm && (
        <ConfirmModal
          title={`'${group.name}' 그룹을 삭제할까요?`}
          message="내역은 그대로 남고 그룹 표시만 사라집니다."
          failure="그룹을 삭제하지 못했습니다"
          onConfirm={() => handleDeleteGroup(group.id)}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {isPickOpen && <PickTransactionsSheet group={group} onClose={() => setIsPickOpen(false)} onSaved={refreshMountedApi} />}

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

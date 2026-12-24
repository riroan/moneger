'use client';

import { useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore, useModalStore } from '@/stores';
import { CARD, CardTitle, EmptyState, ListAddButton, ListSkeleton, LoadError, PageSkeleton, QuietButton, SummaryHero } from '@/components/common';
import { refreshMountedApi, useApi } from '@/lib/client/api';
import PickButton from '@/components/groups/PickButton';
import { useGroupTransactions } from '@/hooks/useGroupTransactions';
import { useMutate } from '@/hooks/useMutate';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import ConfirmModal from '@/components/settings/ConfirmModal';
import MainLayout from '@/components/layout/MainLayout';
import TransactionItem from '@/components/transactions/TransactionItem';
import { MdChevronLeft } from 'react-icons/md';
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
  const mutate = useMutate();
  const { openEditModal, openSavingsTransactionModal, openTransactionModalWith } = useModalStore();
  const { data: group, isLoading, error, refetch } = useApi<GroupDetail>(userId ? `/api/groups/${id}` : null);
  const { transactions, isLoading: isLoadingTransactions, isLoadingMore, refetch: refetchTransactions, loadMore } =
    useGroupTransactions(userId ? id : null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPickOpen, setIsPickOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  const addHere = () => openTransactionModalWith({ groupId: id });

  const handleEditGroup = async (groupData: { id: string; name: string; description?: string; icon?: string; color?: string }) => {
    const saved = await mutate(`/api/groups/${groupData.id}`, 'PATCH', groupData, '그룹을 수정하지 못했습니다');
    if (saved) await refetch();
    return saved;
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (await mutate(`/api/groups/${groupId}`, 'DELETE', undefined, '그룹을 삭제하지 못했습니다', '그룹을 삭제했습니다')) router.push('/groups');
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

  return (
    <MainLayout requiredFeature="GROUPS">
      <div className="animate-[fadeIn_0.2s_ease-out]">
        {/* 좁은 화면은 머리글에 '그룹'과 뒤로 가기가 이미 있어 이름을 요약 카드가 맡는다 */}
        <h1 className="mb-4 hidden items-center gap-1 text-2xl font-bold tracking-tight text-text-primary lg:flex">
          <Link href="/groups" aria-label="그룹 목록으로" className="tap-target -ml-2 rounded-lg p-1 text-text-secondary transition-colors hover:text-text-primary">
            <MdChevronLeft aria-hidden />
          </Link>
          {group.name}
        </h1>

        <SummaryHero
          label={
            <>
              <span className="font-medium text-text-primary [overflow-wrap:anywhere] lg:hidden">{group.name}</span>
              <span className="max-lg:hidden">쓴 돈</span>
            </>
          }
          value={formatCurrency(group.totalExpense)}
          // 건수는 바로 아래 '내역'에 있다
          sub={group.description ? <span className="[overflow-wrap:anywhere]">{group.description}</span> : undefined}
          stats={
            group.totalIncome > 0
              ? [
                  { label: '들어온 돈', value: formatCurrency(group.totalIncome), tone: 'text-accent-mint' },
                  { label: '합계', value: formatSignedCurrency(group.netAmount) },
                ]
              : []
          }
        >
          <div className="mt-3 flex gap-2">
            <QuietButton aria-label="그룹 수정" onClick={() => setIsEditModalOpen(true)}>수정</QuietButton>
            <QuietButton danger className="max-sm:ml-auto" aria-label="그룹 삭제" onClick={() => setShowDeleteConfirm(true)}>삭제</QuietButton>
          </div>
        </SummaryHero>

        {/* 내역 */}
        <div className={CARD}>
          <CardTitle
            className="mb-1"
            count={group.transactionCount > 0 ? group.transactionCount : undefined}
            action={
              <span className="flex items-center gap-4">
                <PickButton onClick={() => setIsPickOpen(true)} />
                {group.transactionCount > 0 && <ListAddButton label="이 그룹에 내역 추가" onClick={addHere} />}
              </span>
            }
          >
            내역
          </CardTitle>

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
                  {isLoadingMore ? '불러오는 중…' : `더 보기 (${transactions.length}/${group.transactionCount})`}
                </button>
              )}
            </div>
          ) : (
            <EmptyState action={{ label: '내역 추가', onClick: addHere }}>
              이미 적은 내역을 넣거나, 내역을 적을 때 이 그룹을 고르면 모입니다
            </EmptyState>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title={`'${group.name}' 그룹을 삭제할까요?`}
        message="내역은 그대로 남고 그룹 표시만 사라집니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onConfirm={async () => {
          setIsDeleting(true);
          await handleDeleteGroup(group.id);
          setIsDeleting(false);
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />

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

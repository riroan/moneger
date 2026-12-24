'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatNumber } from '@/utils/formatters';
import { useModalStore } from '@/stores';
import TransactionItem from '@/components/transactions/TransactionItem';
import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';
import type { TransactionWithCategory } from '@/types';
import { CARD, CardTitle, DisclosureRow, EmptyState, ListAddButton, ListSkeleton, LoadError, PageSkeleton, QuietButton, StatRows, SummaryHero } from '@/components/common';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { peekApi, refreshMountedApi, useApi } from '@/lib/client/api';
import { useGroupTransactions } from '@/hooks/useGroupTransactions';
import { useMutate } from '@/hooks/useMutate';
import { DOT } from '@/lib/utils/dot';
import PickButton from './PickButton';

const GroupFormSheet = lazyClient(() => import('./GroupFormSheet'));
const PickTransactionsSheet = lazyClient(() => import('./PickTransactionsSheet'));

const MAX_GROUPS = 20;

interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  incomeCount: number;
  expenseCount: number;
  transactionCount: number;
}

interface GroupsTabProps {
  onDataChange?: () => void;
}

export const GROUP_ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  folder: MdFolder,
  travel: MdFlight,
  home: MdHome,
  celebration: MdCelebration,
  work: MdWork,
  school: MdSchool,
  shopping: MdShoppingBag,
  health: MdFavorite,
};

function DetailError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center text-sm text-text-secondary">
      <p>{message}</p>
      <button type="button" onClick={onRetry} className="min-h-11 px-4 font-medium text-accent-blue cursor-pointer">
        다시 시도
      </button>
    </div>
  );
}

/** 그룹은 거의 지출뿐이라 색 없이 쓴 돈을, 번 돈이 더 많을 때만 + 초록 */
const groupAmount = (group: GroupSummary) => (group.netAmount > 0 ? formatSignedCurrency(group.netAmount) : formatCurrency(-group.netAmount));
const groupTone = (group: GroupSummary) => (group.netAmount > 0 ? 'text-accent-mint' : '');

export default function GroupsTab({ onDataChange }: GroupsTabProps) {
  usePreload([GroupFormSheet, PickTransactionsSheet]);
  const router = useRouter();
  const { openEditModal, openSavingsTransactionModal, openTransactionModalWith } = useModalStore();
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 1024);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const { data: groupData, isLoading, error, refetch: fetchGroups } = useApi<GroupSummary[]>('/api/groups');
  const groups = useMemo(() => groupData ?? [], [groupData]);
  const mutate = useMutate();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPickOpen, setIsPickOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // 데스크톱: 선택된 그룹 상세
  const [pickedGroupId, setSelectedGroupId] = useState<string | null>(null);
  // 데스크톱은 상세 칸이 늘 있으므로 고르기 전엔 첫 그룹을 보인다
  const selectedGroupId = pickedGroupId ?? (isDesktop ? groups[0]?.id ?? null : null);
  // 주소마다 캐시되므로, 빠르게 옮겨 다녀도 앞 그룹의 답이 지금 그룹 자리에 오지 않는다
  const {
    transactions: detailTransactions,
    isLoading: isDetailLoading,
    isLoadingMore,
    error: detailError,
    refetch: refetchDetail,
    loadMore,
  } = useGroupTransactions(selectedGroupId);

  const handleGroupClick = (group: GroupSummary) => {
    if (!isDesktop) {
      // 모바일/태블릿: 토글 (같은 그룹 클릭 시 닫기)
      setSelectedGroupId(selectedGroupId === group.id ? null : group.id);
    } else {
      setSelectedGroupId(group.id);
    }
  };

  const handleAddGroup = async (groupData: { name: string; description?: string; icon?: string; color?: string }) => {
    const saved = await mutate('/api/groups', 'POST', groupData, '그룹을 만들지 못했습니다');
    if (saved) {
      const known = new Set(groups.map((group) => group.id));
      await fetchGroups();
      // 만들자마자 펼친다 — 다음에 할 일(내역 넣기)이 그 안에 있다
      const created = peekApi<GroupSummary[]>('/api/groups')?.find((group) => !known.has(group.id));
      if (created) setSelectedGroupId(created.id);
      onDataChange?.();
    }
    return saved;
  };

  const handleEditGroup = async (groupData: { id: string; name: string; description?: string; icon?: string; color?: string }) => {
    const saved = await mutate(`/api/groups/${groupData.id}`, 'PATCH', groupData, '그룹을 수정하지 못했습니다');
    if (saved) {
      await fetchGroups();
      onDataChange?.();
    }
    return saved;
  };

  const handleDeleteGroup = async (id: string) => {
    const saved = await mutate(`/api/groups/${id}`, 'DELETE', undefined, '그룹을 삭제하지 못했습니다', '그룹을 삭제했습니다');
    if (saved) {
      setSelectedGroupId(null);
      await fetchGroups();
      onDataChange?.();
    }
  };

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  const canAddGroup = groups.length < MAX_GROUPS;

  const { totalExpense, totalIncome, totalTransactions } = useMemo(() => ({
    totalExpense: groups.reduce((sum, g) => sum + g.totalExpense, 0),
    totalIncome: groups.reduce((sum, g) => sum + g.totalIncome, 0),
    totalTransactions: groups.reduce((sum, g) => sum + g.transactionCount, 0),
  }), [groups]);

  const getIconComponent = useCallback((iconName: string | null) => {
    return GROUP_ICON_MAP[iconName || 'folder'] || MdFolder;
  }, []);

  const groupIcon = (group: GroupSummary) => {
    const Icon = getIconComponent(group.icon);
    // 홈의 그룹 카드와 같은 모양. 타일을 두르면 좁은 화면에서 이름이 두 줄로 갈린다
    return <Icon aria-hidden className="shrink-0 text-xl" style={{ color: group.color || 'var(--accent-purple)' }} />;
  };

  const selectedGroup = useMemo(() => groups.find((g) => g.id === selectedGroupId), [groups, selectedGroupId]);

  if (isLoading) return <PageSkeleton heroRows={0} rows={3} />;
  if (!groupData) return <LoadError message={error ?? ''} onRetry={fetchGroups} />;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      {groups.length > 0 && <SummaryHero
        label="그룹에서 쓴 돈"
        value={formatCurrency(totalExpense)}
        sub={`그룹 ${groups.length}개${DOT}내역 ${totalTransactions}건`}
        // 수입이 있을 때만 — 대부분의 그룹은 지출뿐이라 '수입 ₩0 · 합계 = 지출'이 같은 말을 세 번 했다
        stats={
          totalIncome > 0
            ? [
                { label: '수입', value: formatCurrency(totalIncome), tone: 'text-accent-mint' },
                { label: '합계', value: formatSignedCurrency(totalIncome - totalExpense) },
              ]
            : []
        }
      />}

      {/* 마스터-디테일 레이아웃 (데스크톱) / 목록만 (모바일) */}
      <div className={`grid grid-cols-1 items-start gap-4 ${groups.length > 0 ? 'lg:grid-cols-[340px_1fr]' : ''}`}>
        {/* 왼쪽: 그룹 목록 */}
        <div className={CARD}>
          {groups.length > 0 && <CardTitle
            count={`${groups.length}/${MAX_GROUPS}`}
            action={<ListAddButton label="그룹 추가" isFull={!canAddGroup} onClick={() => setIsAddModalOpen(true)} />}
          >
            그룹 목록
          </CardTitle>}

          {groups.length > 0 ? (
            isDesktop ? (
              <ul className="-mx-2 flex flex-col gap-1">
                {groups.map((group) => (
                  <li key={group.id}>
                    <button
                      type="button"
                      onClick={() => handleGroupClick(group)}
                      aria-current={selectedGroupId === group.id ? 'true' : undefined}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors ${
                        selectedGroupId === group.id ? 'bg-accent-blue/10' : 'hover:bg-bg-card-hover'
                      }`}
                    >
                      {groupIcon(group)}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-text-primary [overflow-wrap:anywhere]">{group.name}</span>
                        <span className="mt-0.5 flex justify-between gap-3 text-sm">
                          <span className="text-text-muted">{group.transactionCount}건</span>
                          <span className={`whitespace-nowrap font-semibold tabular-nums ${groupTone(group)}`}>{groupAmount(group)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flat-list">
                {groups.map((group) => (
                  <DisclosureRow
                    key={group.id}
                    leading={groupIcon(group)}
                    title={group.name}
                    value={<span className={groupTone(group)}>{groupAmount(group)}</span>}
                    meta={`${group.transactionCount}건`}
                    expanded={selectedGroupId === group.id}
                    onToggle={() => handleGroupClick(group)}
                  >
                    <div className="mb-3 flex flex-wrap gap-2">
                      <QuietButton aria-label={`${group.name}에 내역 추가`} onClick={() => openTransactionModalWith({ groupId: group.id })}>내역 추가</QuietButton>
                      <QuietButton onClick={() => setIsPickOpen(true)}>적은 내역 넣기</QuietButton>
                      <QuietButton aria-label="그룹 수정" onClick={() => setIsEditModalOpen(true)}>수정</QuietButton>
                      <QuietButton danger className="ml-auto" aria-label="그룹 삭제" onClick={() => setShowDeleteConfirm(true)}>삭제</QuietButton>
                    </div>
                        {/* 요약: 지출뿐이면 바로 위 줄과 같은 말이라 생략 */}
                        {group.totalIncome > 0 && (
                          <StatRows
                            className="mb-3"
                            items={[
                              { label: '수입', value: `₩${formatNumber(group.totalIncome)}`, tone: 'text-accent-mint' },
                              { label: '지출', value: `₩${formatNumber(group.totalExpense)}`, tone: 'text-accent-coral' },
                              { label: '합계', value: formatSignedCurrency(group.netAmount) },
                            ]}
                          />
                        )}

                        {/* 내역 */}
                        <div>
                          {isDetailLoading ? (
                            <ListSkeleton rows={2} />
                          ) : detailError && detailTransactions.length === 0 ? (
                            <DetailError message={detailError} onRetry={refetchDetail} />
                          ) : detailTransactions.length > 0 ? (
                            <div className="flex flex-col divide-y divide-[var(--border)]">
                              {detailTransactions.slice(0, 5).map((tx) => (
                                <TransactionItem
                                  key={tx.id}
                                  transaction={tx}
                                  onClick={() => handleTransactionClick(tx)}
                                />
                              ))}
                              {detailTransactions.length > 5 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/groups/${group.id}`);
                                  }}
                                  className="text-xs text-text-muted hover:text-text-secondary text-center min-h-11 cursor-pointer"
                                >
                                  전체 {group.transactionCount}건 보기 →
                                </button>
                              )}
                            </div>
                          ) : (
                            <p className="py-2 text-xs text-text-muted">이미 적은 내역을 넣거나, 내역을 적을 때 이 그룹을 고르면 모입니다</p>
                          )}
                        </div>
                  </DisclosureRow>
                ))}
              </ul>
            )
          ) : (
            <EmptyState title="한데 묶어 볼 지출을 모아보세요" action={{ label: '그룹 만들기', onClick: () => setIsAddModalOpen(true) }}>
              여행·이사처럼 여러 번 나눠 쓴 돈이 모두 얼마였는지 보여줍니다
            </EmptyState>
          )}
        </div>

        {/* 오른쪽: 선택된 그룹 상세 (데스크톱만) */}
        {isDesktop && groups.length > 0 && (
          <div className="hidden lg:block">
            {selectedGroup ? (
              <div className="flex flex-col gap-4">
                {/* 그룹 헤더 */}
                <div className={CARD}>
                  <div className="mb-4 flex items-center gap-3">
                    {groupIcon(selectedGroup)}
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-semibold text-text-primary [overflow-wrap:anywhere]">{selectedGroup.name}</h2>
                      {selectedGroup.description && (
                        <p className="text-sm text-text-muted [overflow-wrap:anywhere]">{selectedGroup.description}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <QuietButton aria-label="그룹 수정" onClick={() => setIsEditModalOpen(true)}>수정</QuietButton>
                      <QuietButton danger aria-label="그룹 삭제" onClick={() => setShowDeleteConfirm(true)}>삭제</QuietButton>
                    </div>
                  </div>

                  {/* 요약 */}
                  <StatRows
                    items={[
                      ...(selectedGroup.totalIncome > 0
                        ? [{ label: '수입', value: `₩${formatNumber(selectedGroup.totalIncome)}`, tone: 'text-accent-mint' }]
                        : []),
                      { label: '지출', value: `₩${formatNumber(selectedGroup.totalExpense)}` },
                      ...(selectedGroup.totalIncome > 0
                        ? [{ label: '합계', value: formatSignedCurrency(selectedGroup.netAmount) }]
                        : []),
                    ]}
                  />
                </div>

                {/* 내역 */}
                <div className={CARD}>
                  <CardTitle
                    count={selectedGroup.transactionCount > 0 ? `${selectedGroup.transactionCount}건` : undefined}
                    action={
                      <span className="flex items-center gap-4">
                        <PickButton onClick={() => setIsPickOpen(true)} />
                        <ListAddButton
                          label={`${selectedGroup.name}에 내역 추가`}
                          onClick={() => openTransactionModalWith({ groupId: selectedGroup.id })}
                        />
                      </span>
                    }
                  >
                    내역
                  </CardTitle>

                  {isDetailLoading ? (
                    <ListSkeleton rows={5} />
                  ) : detailError && detailTransactions.length === 0 ? (
                    <DetailError message={detailError} onRetry={refetchDetail} />
                  ) : detailTransactions.length > 0 ? (
                    <div className="flex flex-col divide-y divide-[var(--border)]">
                      {detailTransactions.map((tx) => (
                        <TransactionItem
                          key={tx.id}
                          transaction={tx}
                          onClick={() => handleTransactionClick(tx)}
                        />
                      ))}
                      {selectedGroup.transactionCount > detailTransactions.length && (
                        <QuietButton onClick={loadMore} disabled={isLoadingMore} className="mt-3">
                          {isLoadingMore ? '불러오는 중…' : `더 보기 (${detailTransactions.length}/${selectedGroup.transactionCount})`}
                        </QuietButton>
                      )}
                    </div>
                  ) : (
                    <EmptyState>이미 적은 내역을 넣거나, 내역을 적을 때 이 그룹을 고르면 모입니다</EmptyState>
                  )}
                </div>
              </div>
            ) : groups.length > 0 ? (
              <div className={`${CARD} flex items-center justify-center min-h-[300px]`}>
                <p className="text-text-muted text-sm">왼쪽에서 그룹을 선택해주세요</p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* 모달 */}
      {isAddModalOpen && (
        <GroupFormSheet onClose={() => setIsAddModalOpen(false)} onSave={handleAddGroup} />
      )}

      <ConfirmModal
        isOpen={showDeleteConfirm && !!selectedGroup}
        title={`'${selectedGroup?.name ?? ''}' 그룹을 삭제할까요?`}
        message="내역은 그대로 남고 그룹 표시만 사라집니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onConfirm={async () => {
          if (!selectedGroup) return;
          setIsDeleting(true);
          await handleDeleteGroup(selectedGroup.id);
          setIsDeleting(false);
          setShowDeleteConfirm(false);
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      {isPickOpen && selectedGroup && (
        <PickTransactionsSheet group={selectedGroup} onClose={() => setIsPickOpen(false)} onSaved={refreshMountedApi} />
      )}

      {isEditModalOpen && selectedGroup && (
        <GroupFormSheet
          group={selectedGroup}
          onClose={() => setIsEditModalOpen(false)}
          onSave={(form) => handleEditGroup({ id: selectedGroup.id, ...form })}
        />
      )}
    </div>
  );
}

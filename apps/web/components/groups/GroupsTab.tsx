'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { formatNumber } from '@/utils/formatters';
import { useModalStore } from '@/stores';
import TransactionItem from '@/components/transactions/TransactionItem';
import { FaPlus } from 'react-icons/fa';
import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite, MdEdit, MdDelete } from 'react-icons/md';
import type { TransactionWithCategory } from '@/types';
import { ListSkeleton, LoadError, PageSkeleton, StatRows, SummaryHero } from '@/components/common';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { pressable } from '@/lib/utils/pressable';
import { useApi } from '@/lib/client/api';
import { useGroupTransactions } from '@/hooks/useGroupTransactions';
import { useMutate } from '@/hooks/useMutate';

const AddGroupModal = dynamic(() => import('./AddGroupModal'), { ssr: false });
const EditGroupModal = dynamic(() => import('./EditGroupModal'), { ssr: false });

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

export default function GroupsTab({ onDataChange }: GroupsTabProps) {
  const router = useRouter();
  const { openEditModal, openSavingsTransactionModal } = useModalStore();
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
      await fetchGroups();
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
    const saved = await mutate(`/api/groups/${id}`, 'DELETE', undefined, '그룹을 삭제하지 못했습니다');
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

  const selectedGroup = useMemo(() => groups.find((g) => g.id === selectedGroupId), [groups, selectedGroupId]);

  if (isLoading) return <PageSkeleton heroRows={0} rows={3} />;
  if (!groupData) return <LoadError message={error ?? ''} onRetry={fetchGroups} />;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <SummaryHero
        label="그룹에서 쓴 돈"
        value={formatCurrency(totalExpense)}
        sub={`그룹 ${groups.length}개 · 거래 ${totalTransactions}건`}
        // 수입이 있을 때만 — 대부분의 그룹은 지출뿐이라 '수입 ₩0 · 합계 = 지출'이 같은 말을 세 번 했다
        stats={
          totalIncome > 0
            ? [
                { label: '수입', value: formatCurrency(totalIncome), tone: 'text-accent-mint' },
                { label: '합계', value: formatSignedCurrency(totalIncome - totalExpense) },
              ]
            : []
        }
      />

      {/* 마스터-디테일 레이아웃 (데스크톱) / 목록만 (모바일) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[340px_1fr]">
        {/* 왼쪽: 그룹 목록 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
              <MdFolder className="text-lg sm:text-xl text-accent-purple" /> 거래 그룹
              <span className="text-xs sm:text-sm text-text-muted font-normal">({groups.length}/{MAX_GROUPS})</span>
            </h2>
            {canAddGroup ? (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
              >
                <FaPlus className="text-xs" /> 추가
              </button>
            ) : (
              <span className="text-xs sm:text-sm text-text-muted">최대</span>
            )}
          </div>

          {groups.length > 0 ? (
            <div className="flat-list flex flex-col gap-2">
              {groups.map((group) => {
                const IconComponent = getIconComponent(group.icon);
                const isSelected = selectedGroupId === group.id;
                const isAccordionExpanded = !isDesktop && isSelected;
                return (
                  <div key={group.id} className="flat-row">
                    <div
                      aria-expanded={isDesktop ? undefined : isSelected}
                      className={`rounded-[12px] cursor-pointer transition-all p-3 max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-4 focus-visible:outline-2 focus-visible:outline-accent-blue ${
                        isSelected
                          ? 'bg-accent-blue/10 border border-accent-blue/30'
                          : 'bg-bg-secondary hover:bg-bg-card-hover border border-transparent'
                      }`}
                      {...pressable(() => handleGroupClick(group))}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: group.color ? `${group.color}20` : 'rgba(99, 102, 241, 0.15)' }}
                        >
                          <IconComponent className="text-base" style={{ color: group.color || '#6366F1' }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">{group.name}</p>
                          <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                            <span className={group.netAmount >= 0 ? 'text-accent-mint' : 'text-accent-coral'}>{group.netAmount >= 0 ? '+' : '-'}₩{formatNumber(Math.abs(group.netAmount))}</span>
                            <span>·</span>
                            <span>{group.transactionCount}건</span>
                          </div>
                        </div>
                        {!isDesktop && (
                          <svg
                            width="16" height="16" viewBox="0 0 16 16" fill="none"
                            className={`text-text-muted transition-transform flex-shrink-0 ${isAccordionExpanded ? 'rotate-180' : ''}`}
                          >
                            <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        )}
                      </div>
                    </div>

                    {/* 모바일 아코디언 상세 */}
                    {isAccordionExpanded && (
                      <div className="mt-2 animate-[fadeIn_0.2s_ease-out]">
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

                        {/* 거래 내역 */}
                        <div className="pb-2">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-text-secondary">거래 내역 ({group.transactionCount}건)</p>
                            <div className="-mr-2 flex">
                              <button aria-label="그룹 수정"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsEditModalOpen(true);
                                }}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:text-text-secondary cursor-pointer"
                              >
                                <MdEdit className="text-lg" />
                              </button>
                              <button aria-label="그룹 삭제"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowDeleteConfirm(true);
                                }}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:text-accent-coral cursor-pointer"
                              >
                                <MdDelete className="text-lg" />
                              </button>
                            </div>
                          </div>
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
                                  className="text-xs text-text-muted hover:text-text-secondary text-center py-2 cursor-pointer"
                                >
                                  전체 {group.transactionCount}건 보기 →
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-center text-text-muted py-4 text-xs">
                              연결된 거래가 없습니다
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center text-text-muted py-12">
              <MdFolder className="text-4xl mx-auto mb-2 opacity-50" />
              <p className="text-sm">아직 그룹이 없습니다</p>
              <p className="text-xs mt-1">여행, 이사 등 특별한 지출을<br />그룹으로 관리해보세요</p>
            </div>
          )}
        </div>

        {/* 오른쪽: 선택된 그룹 상세 (데스크톱만) */}
        {isDesktop && (
          <div className="hidden lg:block">
            {selectedGroup ? (
              <div className="flex flex-col gap-4">
                {/* 그룹 헤더 */}
                <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
                  <div className="flex items-center gap-3 mb-4">
                    {(() => {
                      const IconComponent = getIconComponent(selectedGroup.icon);
                      return (
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: selectedGroup.color ? `${selectedGroup.color}20` : 'rgba(99, 102, 241, 0.15)' }}
                        >
                          <IconComponent className="text-xl" style={{ color: selectedGroup.color || '#6366F1' }} />
                        </div>
                      );
                    })()}
                    <div className="flex-1 min-w-0">
                      <h2 className="text-lg font-bold text-text-primary [overflow-wrap:anywhere]">{selectedGroup.name}</h2>
                      {selectedGroup.description && (
                        <p className="text-xs text-text-muted [overflow-wrap:anywhere]">{selectedGroup.description}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button aria-label="그룹 수정"
                        onClick={() => setIsEditModalOpen(true)}
                        className="w-9 h-9 rounded-xl bg-bg-secondary flex items-center justify-center cursor-pointer hover:bg-bg-card-hover transition-colors"
                      >
                        <MdEdit className="text-lg text-text-secondary" />
                      </button>
                      <button aria-label="그룹 삭제"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="w-9 h-9 rounded-xl bg-bg-secondary flex items-center justify-center cursor-pointer hover:bg-accent-coral/20 transition-colors"
                      >
                        <MdDelete className="text-lg text-text-secondary" />
                      </button>
                    </div>
                  </div>

                  {/* 요약 */}
                  <StatRows
                    items={[
                      ...(selectedGroup.totalIncome > 0
                        ? [{ label: '수입', value: `₩${formatNumber(selectedGroup.totalIncome)}`, tone: 'text-accent-mint' }]
                        : []),
                      { label: '지출', value: `₩${formatNumber(selectedGroup.totalExpense)}`, tone: 'text-accent-coral' },
                      ...(selectedGroup.totalIncome > 0
                        ? [{ label: '합계', value: formatSignedCurrency(selectedGroup.netAmount) }]
                        : []),
                    ]}
                  />
                </div>

                {/* 거래 내역 */}
                <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
                  <h3 className="text-base font-semibold mb-4">
                    거래 내역 <span className="text-text-muted font-normal text-sm">({selectedGroup.transactionCount}건)</span>
                  </h3>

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
                        <button
                          type="button"
                          onClick={loadMore}
                          disabled={isLoadingMore}
                          className="min-h-11 text-sm text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingMore ? '불러오는 중...' : `더 보기 (${detailTransactions.length}/${selectedGroup.transactionCount})`}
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
            ) : groups.length > 0 ? (
              <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4 flex items-center justify-center min-h-[300px]">
                <p className="text-text-muted text-sm">왼쪽에서 그룹을 선택하세요</p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* 모달 */}
      {isAddModalOpen && (
        <AddGroupModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddGroup}
        />
      )}

      <ConfirmModal
        isOpen={showDeleteConfirm && !!selectedGroup}
        title={`'${selectedGroup?.name ?? ''}' 그룹을 삭제할까요?`}
        message="거래 내역은 그대로 남고 그룹 표시만 사라집니다."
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

      {isEditModalOpen && selectedGroup && (
        <EditGroupModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onEdit={handleEditGroup}
          group={selectedGroup}
        />
      )}
    </div>
  );
}

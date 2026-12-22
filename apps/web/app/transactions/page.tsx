'use client';

import { useAuthStore, useModalStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import TransactionsTab from '@/components/tabs/TransactionsTab';
import type { TransactionWithCategory } from '@/types';

// 컴포넌트 밖에 두어 늘 같은 함수 — 시트를 열 때마다 긴 목록이 다시 그려지지 않게
const handleTransactionClick = (tx: TransactionWithCategory) => {
  const { openEditModal, openSavingsTransactionModal } = useModalStore.getState();
  if (tx.savingsGoalId) openSavingsTransactionModal(tx);
  else openEditModal(tx);
};

export default function TransactionsPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout>
      {userId && <TransactionsTab onTransactionClick={handleTransactionClick} />}
    </MainLayout>
  );
}

'use client';

import { useAuthStore, useModalStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import TransactionsTab from '@/components/tabs/TransactionsTab';
import type { TransactionWithCategory } from '@/types';

export default function TransactionsPage() {
  const userId = useAuthStore((state) => state.userId);
  const { openEditModal, openSavingsTransactionModal } = useModalStore();

  const handleTransactionClick = (tx: TransactionWithCategory) => {
    if (tx.savingsGoalId) {
      openSavingsTransactionModal(tx);
    } else {
      openEditModal(tx);
    }
  };

  return (
    <MainLayout>
      {userId && <TransactionsTab onTransactionClick={handleTransactionClick} />}
    </MainLayout>
  );
}

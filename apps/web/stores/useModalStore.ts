import { create } from 'zustand';
import { refreshCachedApi, refreshMountedApi } from '@/lib/client/api';
import { QUICK_PICKS_URL } from '@/lib/client/quick-picks-url';
import type { TransactionWithCategory } from '@/types';

interface ModalState {
  isTransactionModalOpen: boolean;
  /** 달력에서 고른 날(YYYY-MM-DD)에 추가할 때. 없으면 오늘 */
  presetDate: string | null;
  isEditModalOpen: boolean;
  isDeleteConfirmOpen: boolean;
  isSavingsTransactionModalOpen: boolean;
  editingTransaction: TransactionWithCategory | null;
  isSubmitting: boolean;
  transactionVersion: number;
}

interface ModalActions {
  openTransactionModal: () => void;
  openTransactionModalOn: (date: string) => void;
  closeTransactionModal: () => void;
  openEditModal: (transaction: TransactionWithCategory) => void;
  closeEditModal: () => void;
  openDeleteConfirm: () => void;
  closeDeleteConfirm: () => void;
  openSavingsTransactionModal: (transaction: TransactionWithCategory) => void;
  closeSavingsTransactionModal: () => void;
  closeAllModals: () => void;
  setEditingTransaction: (transaction: TransactionWithCategory | null) => void;
  setSubmitting: (isSubmitting: boolean) => void;
  notifyTransactionChange: () => void;
}

type ModalStore = ModalState & ModalActions;

export const useModalStore = create<ModalStore>((set) => ({
  isTransactionModalOpen: false,
  presetDate: null,
  isEditModalOpen: false,
  isDeleteConfirmOpen: false,
  isSavingsTransactionModalOpen: false,
  editingTransaction: null,
  isSubmitting: false,
  transactionVersion: 0,

  openTransactionModal: () => set({ isTransactionModalOpen: true, presetDate: null }),
  openTransactionModalOn: (date) => set({ isTransactionModalOpen: true, presetDate: date }),
  closeTransactionModal: () => set({ isTransactionModalOpen: false }),

  openEditModal: (transaction) => set({
    isEditModalOpen: true,
    editingTransaction: transaction
  }),
  closeEditModal: () => set({
    isEditModalOpen: false,
    editingTransaction: null
  }),

  openDeleteConfirm: () => set({ isDeleteConfirmOpen: true }),
  closeDeleteConfirm: () => set({ isDeleteConfirmOpen: false }),

  openSavingsTransactionModal: (transaction) => set({
    isSavingsTransactionModalOpen: true,
    editingTransaction: transaction,
  }),
  closeSavingsTransactionModal: () => set({
    isSavingsTransactionModalOpen: false,
    editingTransaction: null,
  }),

  closeAllModals: () => set({
    isTransactionModalOpen: false,
    isEditModalOpen: false,
    isDeleteConfirmOpen: false,
    isSavingsTransactionModalOpen: false,
    editingTransaction: null,
  }),

  setEditingTransaction: (transaction) => set({ editingTransaction: transaction }),
  setSubmitting: (isSubmitting) => set({ isSubmitting }),
  notifyTransactionChange: () => {
    refreshMountedApi();
    refreshCachedApi(QUICK_PICKS_URL);
    set((state) => ({ transactionVersion: state.transactionVersion + 1 }));
  },
}));

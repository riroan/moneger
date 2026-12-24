import { create } from 'zustand';
import { refreshCachedApi, refreshMountedApi } from '@/lib/client/api';
import { DESCRIPTIONS_URL, QUICK_PICKS_URL } from '@/lib/client/quick-picks-url';
import type { TransactionDraft } from '@/lib/client/draft';
import type { TransactionWithCategory } from '@/types';

/** 추가 시트를 열 때 미리 정해 둔 값 */
export interface TransactionPreset {
  /** 달력에서 고른 날(YYYY-MM-DD). 없으면 오늘 */
  date?: string;
  /** 보고 있던 그룹 */
  groupId?: string;
  /** 산 물건의 이름과 값(위시리스트의 '지출로 기록') */
  description?: string;
  amount?: number;
  /** 앱이 닫혀 끊긴 내용. 있으면 이것으로 채운다 */
  draft?: TransactionDraft;
}

interface ModalState {
  isTransactionModalOpen: boolean;
  preset: TransactionPreset | null;
  isEditModalOpen: boolean;
  isDeleteConfirmOpen: boolean;
  isSavingsTransactionModalOpen: boolean;
  editingTransaction: TransactionWithCategory | null;
  isSubmitting: boolean;
  transactionVersion: number;
}

interface ModalActions {
  openTransactionModal: () => void;
  openTransactionModalWith: (preset: TransactionPreset) => void;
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
  preset: null,
  isEditModalOpen: false,
  isDeleteConfirmOpen: false,
  isSavingsTransactionModalOpen: false,
  editingTransaction: null,
  isSubmitting: false,
  transactionVersion: 0,

  openTransactionModal: () => set({ isTransactionModalOpen: true, preset: null }),
  openTransactionModalWith: (preset) => set({ isTransactionModalOpen: true, preset }),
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
    refreshCachedApi(DESCRIPTIONS_URL);
    set((state) => ({ transactionVersion: state.transactionVersion + 1 }));
  },
}));

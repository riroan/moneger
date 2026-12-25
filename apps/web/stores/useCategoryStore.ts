import { create } from 'zustand';
import { bootFetch } from '@/lib/client/boot';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import type { Category } from '@/types';

interface CategoryState {
  categories: Category[];
  isLoading: boolean;
  /** 마지막으로 받으려다 실패했다. 빈 목록을 '카테고리 없음'으로 읽지 않게 */
  hasFailed: boolean;
}

interface CategoryActions {
  setCategories: (categories: Category[]) => void;
  setIsLoading: (isLoading: boolean) => void;
  fetchCategories: (userId: string) => Promise<void>;
}

type CategoryStore = CategoryState & CategoryActions;

export const useCategoryStore = create<CategoryStore>((set) => ({
  categories: [],
  isLoading: false,
  hasFailed: false,

  setCategories: (categories) => set({ categories }),
  setIsLoading: (isLoading) => set({ isLoading }),

  fetchCategories: async (userId: string) => {
    set({ isLoading: true, hasFailed: false });
    try {
      const response = await bootFetch(`/api/categories?userId=${userId}`);
      const data = await response.json();

      // 불러오기 실패를 '카테고리 없음'으로 읽고 기본값을 만들지 않는다
      if (!data.success) {
        set({ hasFailed: true });
        return;
      }
      if (data.data.length > 0) {
        set({ categories: data.data });
      } else {
        // 카테고리가 없으면 기본 카테고리 생성
        const seedResponse = await fetch('/api/categories/seed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
          signal: withTimeLimit(SAVE_LIMIT_MS),
        });
        const seedData = await seedResponse.json();
        if (seedData.success) {
          set({ categories: seedData.data });
        } else {
          set({ hasFailed: true });
        }
      }
    } catch (error) {
      set({ hasFailed: true });
      console.error('Failed to fetch categories:', error instanceof Error ? error.message : 'Unknown error');
    } finally {
      set({ isLoading: false });
    }
  },
}));

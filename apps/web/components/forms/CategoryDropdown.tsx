'use client';

import { useMemo } from 'react';
import { COLOR_LIST, getIconComponent, ICON_LABELS, ICON_LIST } from '@/components/settings/constants';
import { refreshCachedApi } from '@/lib/client/api';
import { createItem } from '@/lib/client/create-item';
import { useAuthStore, useCategoryStore } from '@/stores';
import { byRecentUse } from '@/lib/client/categories';
import type { Category } from '@/types';
import SearchSelect, { type SelectOption } from './SearchSelect';

const DEFAULT_COLOR = '#6B7280';
const FREQUENT_LIMIT = 6;

type CategoryLike = { id: string; name: string; icon?: string | null; color?: string | null };

interface CategoryDropdownProps {
  categories: Category[];
  selectedId: string;
  /** 고쳐 쓰는 기록에 붙어 있던 카테고리. 지운 카테고리라 목록에 없어도 이름을 보여 준다 */
  current?: CategoryLike | null;
  onSelect: (id: string) => void;
  type: 'INCOME' | 'EXPENSE';
  error?: string;
  /** 자주 쓰는 순서로 보이고 바로 누르는 버튼을 붙인다. 직접 적는 내역의 횟수라 고정비에는 맞지 않는다 */
  byUse?: boolean;
}

function toOption(category: CategoryLike): SelectOption {
  const Icon = getIconComponent(category.icon ?? null);
  return { id: category.id, name: category.name, icon: <Icon />, color: category.color || DEFAULT_COLOR };
}

/** 이름만 받고 만들 때의 아이콘·색: 이름과 맞는 아이콘, 가장 덜 쓴 색. 설정에서 바꿀 수 있다 */
export function lookFor(name: string, sameType: CategoryLike[]) {
  const uses = (color: string) => sameType.filter((c) => c.color?.toUpperCase() === color).length;
  return {
    icon: ICON_LIST.find((id) => ICON_LABELS[id].length > 1 && name.includes(ICON_LABELS[id])) ?? 'star',
    color: COLOR_LIST.map((c) => c.value).reduce((best, c) => (uses(c) < uses(best) ? c : best)),
  };
}

export default function CategoryDropdown({ categories, selectedId, current, onSelect, type, error, byUse = false }: CategoryDropdownProps) {
  const { options, frequent } = useMemo(() => {
    const list = categories.filter((c) => c.type === type);
    if (!byUse) return { options: list.map(toOption), frequent: [] };
    const sorted = byRecentUse(list);
    return {
      options: sorted.map(toOption),
      frequent: sorted.filter((c) => (c.recentCount ?? 0) > 0).slice(0, FREQUENT_LIMIT).map(toOption),
    };
  }, [categories, type, byUse]);

  // 못 받은 것을 '카테고리 없음'으로 보이면 이미 있는 이름을 또 만든다
  const { isLoading, hasFailed, fetchCategories } = useCategoryStore();
  const userId = useAuthStore((state) => state.userId);
  const pending =
    categories.length > 0 ? undefined
      : isLoading ? { text: '불러오는 중…' }
        : hasFailed && userId ? { text: '카테고리를 불러오지 못했습니다', onRetry: () => void fetchCategories(userId) }
          : undefined;

  // 맞는 것이 없으면 적던 것을 접고 설정까지 가야 했다
  const create = async (name: string) => {
    // 예산은 비운다 — 예전에 지운 같은 이름이면 되살리는데, 그때 예산까지 말없이 돌아왔다
    const look = lookFor(name, categories.filter((c) => c.type === type));
    const created = await createItem<Category>('/api/categories', { name, type, ...look, defaultBudget: null }, '카테고리를 만들지 못했습니다');
    const store = useCategoryStore.getState();
    store.setCategories([...store.categories, created]);
    refreshCachedApi('/api/categories');
    return created.id;
  };

  return (
    <SearchSelect
      label="카테고리"
      noun="카테고리"
      options={options}
      selectedId={selectedId}
      missingSelected={current ? toOption(current) : undefined}
      onSelect={onSelect}
      onCreate={create}
      error={error}
      pending={pending}
    >
      {frequent.length > 1 && (
        <div
          role="group"
          aria-label="자주 쓰는 카테고리"
          className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap"
        >
          {frequent.map((option) => {
            const isSelected = option.id === selectedId;
            return (
              <button
                key={option.id}
                type="button"
                data-fill
                onClick={() => onSelect(option.id)}
                aria-pressed={isSelected}
                // 같은 것을 바로 위 칸에서 고를 수 있다. Tab은 다음 칸으로 바로 간다
                tabIndex={-1}
                className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
                    : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover active:bg-bg-card-hover'
                }`}
              >
                <span aria-hidden style={{ color: option.color }}>{option.icon}</span>
                {option.name}
              </button>
            );
          })}
        </div>
      )}
    </SearchSelect>
  );
}

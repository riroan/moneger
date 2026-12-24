'use client';

import { useMemo } from 'react';
import { getIconComponent } from '@/components/settings/constants';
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

  return (
    <SearchSelect
      label="카테고리"
      noun="카테고리"
      options={options}
      selectedId={selectedId}
      missingSelected={current ? toOption(current) : undefined}
      onSelect={onSelect}
      error={error}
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

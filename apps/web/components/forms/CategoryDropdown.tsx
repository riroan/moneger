'use client';

import { useMemo } from 'react';
import { getIconComponent } from '@/components/settings/constants';
import type { Category } from '@/types';
import SearchSelect, { type SelectOption } from './SearchSelect';

const DEFAULT_COLOR = '#6B7280';

type CategoryLike = { id: string; name: string; icon?: string | null; color?: string | null };

interface CategoryDropdownProps {
  categories: Category[];
  selectedId: string;
  /** 고쳐 쓰는 기록에 붙어 있던 카테고리. 지운 카테고리라 목록에 없어도 이름을 보여 준다 */
  current?: CategoryLike | null;
  onSelect: (id: string) => void;
  type: 'INCOME' | 'EXPENSE';
  error?: string;
}

function toOption(category: CategoryLike): SelectOption {
  const Icon = getIconComponent(category.icon ?? null);
  return { id: category.id, name: category.name, icon: <Icon />, color: category.color || DEFAULT_COLOR };
}

export default function CategoryDropdown({ categories, selectedId, current, onSelect, type, error }: CategoryDropdownProps) {
  const options = useMemo(() => categories.filter((c) => c.type === type).map(toOption), [categories, type]);

  return (
    <SearchSelect
      label="카테고리"
      noun="카테고리"
      options={options}
      selectedId={selectedId}
      missingSelected={current ? toOption(current) : undefined}
      onSelect={onSelect}
      error={error}
    />
  );
}

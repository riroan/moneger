'use client';

import type { Category } from '@/types';
import { getIconComponent } from './constants';
import SettingsRow from './SettingsRow';
import { CATEGORY_LIMITS } from '@/lib/constants';
import { CardTitle, ListAddButton, ListSkeleton } from '@/components/common';

interface CategoryTabProps {
  categories: Category[];
  isLoading: boolean;
  onAddCategory: (type: 'INCOME' | 'EXPENSE') => void;
  onEditCategory: (category: Category) => void;
}

const SECTIONS = [
  { type: 'EXPENSE', label: '지출' },
  { type: 'INCOME', label: '수입' },
] as const;

export default function CategoryTab({ categories, isLoading, onAddCategory, onEditCategory }: CategoryTabProps) {
  return (
    <div>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {SECTIONS.map(({ type, label }) => {
          const items = categories.filter((category) => category.type === type);
          return (
            <section key={type} className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 pb-2 sm:rounded-[20px]">
              <CardTitle
                className="mb-2"
                count={`${items.length}/${CATEGORY_LIMITS.MAX_PER_TYPE}`}
                action={<ListAddButton label={`${label} 카테고리 추가`} isFull={items.length >= CATEGORY_LIMITS.MAX_PER_TYPE} onClick={() => onAddCategory(type)} />}
              >
                {label}
              </CardTitle>

              {isLoading ? (
                <ListSkeleton rows={3} />
              ) : items.length > 0 ? (
                <div className="divide-y divide-[var(--border)]">
                  {items.map((category) => (
                    <SettingsRow
                      key={category.id}
                      title={category.name}
                      icon={getIconComponent(category.icon)}
                      color={category.color}
                      onClick={() => onEditCategory(category)}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-text-muted">{label} 카테고리가 없습니다</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

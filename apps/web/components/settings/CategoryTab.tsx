'use client';

import type { Category } from '@/types';
import { FaMoneyBillWave, FaCreditCard, FaPlus } from 'react-icons/fa';
import { getIconComponent } from './constants';
import SettingsRow from './SettingsRow';
import { CATEGORY_LIMITS } from '@/lib/constants';
import { ListSkeleton } from '@/components/common';

interface CategoryTabProps {
  categories: Category[];
  isLoading: boolean;
  onAddCategory: (type: 'INCOME' | 'EXPENSE') => void;
  onEditCategory: (category: Category) => void;
}

const SECTIONS = [
  { type: 'EXPENSE', label: '지출', Icon: FaCreditCard, tone: 'text-accent-coral' },
  { type: 'INCOME', label: '수입', Icon: FaMoneyBillWave, tone: 'text-accent-mint' },
] as const;

export default function CategoryTab({ categories, isLoading, onAddCategory, onEditCategory }: CategoryTabProps) {
  return (
    <div>
      <h2 className="mb-4 hidden text-xl font-bold text-text-primary md:block">카테고리</h2>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {SECTIONS.map(({ type, label, Icon, tone }) => {
          const items = categories.filter((category) => category.type === type);
          return (
            <section key={type} className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 pb-2 sm:rounded-[20px]">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
                  <Icon aria-hidden className={`text-base ${tone}`} /> {label}
                  <span className="text-xs font-normal text-text-muted sm:text-sm">
                    ({items.length}/{CATEGORY_LIMITS.MAX_PER_TYPE})
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => onAddCategory(type)}
                  aria-label={`${label} 카테고리 추가`}
                  className="tap-target flex items-center gap-1 text-xs text-text-muted transition-colors hover:text-text-secondary cursor-pointer sm:text-sm"
                >
                  <FaPlus className="text-xs" /> 추가
                </button>
              </div>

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

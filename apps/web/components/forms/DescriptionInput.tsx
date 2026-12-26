'use client';

import { INPUT, LABEL } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { DESCRIPTIONS_URL } from '@/lib/client/quick-picks-url';
import { matchesTyping } from '@/lib/utils/hangul';
import type { Category } from '@/types';

const FOUND_LIMIT = 4;

interface DescriptionInputProps {
  value: string;
  onChange: (value: string) => void;
  categoryId: string;
  /** 지금 종류(지출·수입)에서 고를 수 있는 카테고리. 카테고리를 비워 둔 채 내용부터 칠 때 찾는다 */
  categories?: Category[];
  onCategory?: (categoryId: string) => void;
}

/**
 * 내용 칸. 카테고리를 고르면 거기 자주 적던 내용이 아래에 나와, 자판을 열지 않고 한 번에 채운다.
 * 카테고리를 고르기 전에 내용부터 치면 맞는 내용을 카테고리 이름과 함께 보이고, 누르면 둘 다 채운다.
 */
export default function DescriptionInput({ value, onChange, categoryId, categories = [], onCategory }: DescriptionInputProps) {
  const { data } = useApi<Record<string, string[]>>(DESCRIPTIONS_URL);
  const usual = data?.[categoryId] ?? [];
  const typed = value.trim();
  const found =
    categoryId || !typed || !onCategory
      ? []
      : categories
          .flatMap((category) =>
            (data?.[category.id] ?? []).flatMap((text, rank) =>
              // 앞에서부터 맞는 것 먼저, 그다음은 자주 적은 순서
              matchesTyping(text, typed) ? [{ text, category, order: rank + (matchesTyping(text.slice(0, typed.length), typed) ? 0 : 100) }] : [],
            ),
          )
          .sort((a, b) => a.order - b.order)
          .slice(0, FOUND_LIMIT);
  // 눌러 채운 뒤에도 다른 것으로 바꿀 수 있게 모두 남기고, 치는 중이면 맞는 것만
  const shown = typed && !usual.includes(typed) ? usual.filter((text) => matchesTyping(text, typed)) : usual;

  return (
    <div>
      <label htmlFor="transaction-form-2" className={LABEL}>
        내용 <span className="font-normal text-text-muted">(선택)</span>
      </label>
      <input id="transaction-form-2"
        type="text"
        autoComplete="off"
        placeholder="예: 점심 식사, 월급 등"
        enterKeyHint="done"
        maxLength={100}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // 키보드가 올라올 때 아래의 버튼 줄까지 보이게 올린다
        className={`${INPUT} scroll-mb-16`}
      />
      {found.length > 0 && (
        <div role="group" aria-label="전에 적은 내용" className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap">
          {found.map(({ text, category }) => (
            <button
              key={`${category.id}-${text}`}
              type="button"
              data-fill
              onClick={() => {
                onChange(text);
                onCategory?.(category.id);
              }}
              className="flex min-h-11 max-w-[260px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-bg-secondary px-3 text-sm transition-colors hover:bg-bg-card-hover active:bg-bg-card-hover"
            >
              <span className="min-w-0 truncate font-medium text-text-primary">{text}</span>
              <span className="max-w-[7rem] shrink-0 truncate text-xs text-text-muted">{category.name}</span>
            </button>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <div
          role="group"
          aria-label="자주 적은 내용"
          className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap"
        >
          {shown.map((text) => (
            <button
              key={text}
              type="button"
              data-fill
              aria-pressed={text === typed}
              // 선택 입력이라 다시 누르면 비운다
              onClick={() => onChange(text === typed ? '' : text)}
              className={`min-h-11 max-w-[220px] shrink-0 cursor-pointer truncate rounded-lg border px-3 text-sm font-medium transition-colors ${
                text === typed
                  ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
                  : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover active:bg-bg-card-hover'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

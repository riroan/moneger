'use client';

import { INPUT } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { DESCRIPTIONS_URL } from '@/lib/client/quick-picks-url';
import { matchesTyping } from '@/lib/utils/hangul';

interface DescriptionInputProps {
  value: string;
  onChange: (value: string) => void;
  categoryId: string;
}

/** 내용 칸. 카테고리를 고르면 거기 자주 적던 내용이 아래에 나와, 자판을 열지 않고 한 번에 채운다 */
export default function DescriptionInput({ value, onChange, categoryId }: DescriptionInputProps) {
  const { data } = useApi<Record<string, string[]>>(DESCRIPTIONS_URL);
  const usual = data?.[categoryId] ?? [];
  const typed = value.trim();
  // 눌러 채운 뒤에도 다른 것으로 바꿀 수 있게 모두 남기고, 치는 중이면 맞는 것만
  const shown = typed && !usual.includes(typed) ? usual.filter((text) => matchesTyping(text, typed)) : usual;

  return (
    <div>
      <label htmlFor="transaction-form-2" className="block text-sm text-text-secondary font-medium mb-2">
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
        className={INPUT}
      />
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

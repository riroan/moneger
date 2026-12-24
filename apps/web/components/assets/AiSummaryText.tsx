'use client';

import { useMemo, useState } from 'react';
import { QuietButton } from '@/components/common';
import { aiSections } from '@/lib/utils/ai-sections';

/** AI 한 줄 평. 이름대로 한 줄 요약만 먼저 보이고, 나머지 항목은 펼쳐 읽는다 */
export default function AiSummaryText({ text }: { text: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [summary, ...details] = useMemo(() => aiSections(text), [text]);

  if (!summary) return <p className="mt-3 whitespace-pre-line text-sm leading-6 text-text-secondary">{text}</p>;

  return (
    <>
      <p className="mt-3 text-base leading-7 text-text-primary">{summary.body}</p>
      {isOpen && (
        <dl className="mt-4 divide-y divide-[var(--border)] border-t border-[var(--border)] animate-[fadeIn_0.2s_ease-out]">
          {details.map((section) => (
            <div key={section.title} className="py-3">
              <dt className="text-sm font-medium text-text-primary">{section.title}</dt>
              <dd className="mt-1 text-sm leading-6 text-text-secondary">{section.body}</dd>
            </div>
          ))}
        </dl>
      )}
      <QuietButton onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="mt-3 w-full">
        {isOpen ? '접기' : '자세히 보기'}
      </QuietButton>
    </>
  );
}

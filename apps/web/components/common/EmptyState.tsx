import Link from 'next/link';
import type { ReactNode } from 'react';

type Action = { label: string } & ({ onClick: () => void } | { href: string });

interface EmptyStateProps {
  /** 화면 전체가 비었을 때의 제목 한 줄. 이때는 ₩0 요약이나 '0/10' 목록 머리글을 함께 두지 않는다 */
  title?: string;
  /** 무엇을 하면 무엇이 보이는지 한두 문장. '없습니다'로만 끝내지 않는다 */
  children: ReactNode;
  action?: Action;
  /** 다른 시작 방법이 하나 더 있을 때 */
  secondary?: Action;
}

const ACTION =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-accent-blue/15 px-5 text-sm font-medium text-accent-blue transition-colors hover:bg-accent-blue/25 cursor-pointer';
const SECONDARY =
  'inline-flex min-h-11 items-center justify-center px-3 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary cursor-pointer';

function ActionButton({ action, className }: { action: Action; className: string }) {
  return 'href' in action ? (
    <Link href={action.href} className={className}>
      {action.label}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} className={className}>
      {action.label}
    </button>
  );
}

/** 카드 안의 빈 상태. 화면마다 다르던 것을 하나로 — 설명과, 채우러 가는 버튼 하나 */
export default function EmptyState({ title, children, action, secondary }: EmptyStateProps) {
  return (
    <div className={`text-center ${title ? 'py-8 sm:py-12' : 'pt-4 pb-2'}`}>
      {title && <h2 className="mb-2 text-base sm:text-lg font-semibold text-text-primary break-keep">{title}</h2>}
      <p className="mx-auto max-w-[320px] text-sm leading-relaxed text-text-muted break-keep [overflow-wrap:anywhere]">{children}</p>
      {action && (
        <div className="mt-5 flex flex-col items-center gap-1">
          <ActionButton action={action} className={ACTION} />
          {secondary && <ActionButton action={secondary} className={SECONDARY} />}
        </div>
      )}
    </div>
  );
}

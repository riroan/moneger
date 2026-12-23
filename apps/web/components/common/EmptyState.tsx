import Link from 'next/link';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  /** 무엇을 하면 무엇이 보이는지 한두 문장. '없습니다'로만 끝내지 않는다 */
  children: ReactNode;
  action?: { label: string } & ({ onClick: () => void } | { href: string });
}

const ACTION =
  'mt-4 inline-flex min-h-11 items-center justify-center rounded-[10px] bg-accent-blue/15 px-5 text-sm font-medium text-accent-blue transition-colors hover:bg-accent-blue/25 cursor-pointer';

/** 카드 안의 빈 상태. 화면마다 다르던 것을 하나로 — 설명과, 채우러 가는 버튼 하나 */
export default function EmptyState({ children, action }: EmptyStateProps) {
  return (
    <div className="pt-4 pb-2 text-center">
      <p className="mx-auto max-w-[320px] text-sm leading-relaxed text-text-muted break-keep [overflow-wrap:anywhere]">{children}</p>
      {action &&
        ('href' in action ? (
          <Link href={action.href} className={ACTION}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={ACTION}>
            {action.label}
          </button>
        ))}
    </div>
  );
}

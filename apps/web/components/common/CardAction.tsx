import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface CardActionProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className'> {
  icon?: ReactNode;
  children: ReactNode;
}

/** 상자 없는 회색 글자 — 숫자보다 먼저 보이지 않게. 화면을 옮기는 `MoreLink`도 같은 모양 */
export const CARD_ACTION =
  'tap-target flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-text-muted transition-colors hover:text-text-secondary disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm';

/** 카드 제목·요약 오른쪽의 동작(추가·동기화·달력) */
export default function CardAction({ icon, children, ...props }: CardActionProps) {
  return (
    <button type="button" {...props} className={CARD_ACTION}>
      {icon && <span aria-hidden className="flex">{icon}</span>}
      {children}
    </button>
  );
}

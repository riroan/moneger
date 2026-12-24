import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface CardActionProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className'> {
  icon?: ReactNode;
  children: ReactNode;
}

/** 카드 제목·요약 오른쪽의 동작(추가·전체 보기·동기화·달력). 상자 없는 회색 글자 — 숫자보다 먼저 보이지 않게 */
export default function CardAction({ icon, children, ...props }: CardActionProps) {
  return (
    <button
      type="button"
      {...props}
      className="tap-target flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-text-muted transition-colors hover:text-text-secondary disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm"
    >
      {icon && <span aria-hidden className="flex">{icon}</span>}
      {children}
    </button>
  );
}

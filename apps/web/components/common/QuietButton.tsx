import type { ButtonHTMLAttributes } from 'react';

interface QuietButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 삭제처럼 되돌릴 수 없는 일 */
  danger?: boolean;
}

/** 카드 안의 조용한 버튼(수정·일시정지·잔액 갱신 …). 화면의 주 버튼이 아닌 모든 것 */
export default function QuietButton({ danger = false, className = '', ...props }: QuietButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 cursor-pointer rounded-lg bg-bg-secondary px-3 sm:px-3.5 text-sm whitespace-nowrap transition-colors hover:bg-bg-card-hover disabled:cursor-not-allowed disabled:opacity-50 ${
        danger ? 'text-accent-coral' : 'text-text-secondary hover:text-text-primary'
      } ${className}`}
    />
  );
}

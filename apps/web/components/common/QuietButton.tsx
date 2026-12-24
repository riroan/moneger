import type { ButtonHTMLAttributes } from 'react';

interface QuietButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 삭제처럼 되돌릴 수 없는 일 */
  danger?: boolean;
  /** 그 카드에서 지금 할 일(저축하기·잔액 맞추기). 한 카드에 하나만 */
  accent?: boolean;
}

/** 카드 안의 조용한 버튼(수정·일시정지·잔액 갱신 …). 화면의 주 버튼이 아닌 모든 것 */
export default function QuietButton({ danger = false, accent = false, className = '', ...props }: QuietButtonProps) {
  const tone = accent
    ? 'bg-accent-blue/15 font-medium text-accent-blue hover:bg-accent-blue/25'
    : `bg-bg-secondary hover:bg-bg-card-hover ${danger ? 'text-accent-coral' : 'text-text-secondary hover:text-text-primary'}`;
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 cursor-pointer rounded-lg px-3 sm:px-3.5 text-sm whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tone} ${className}`}
    />
  );
}

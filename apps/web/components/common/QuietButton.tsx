import type { ButtonHTMLAttributes } from 'react';
import { QUIET_BTN } from './button-class';

interface QuietButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 저장하거나 받는 동안. 진짜 disabled를 걸면 키보드로 누른 자리를 잃어 다음 Tab이 화면 처음으로 가므로, 눌러도 아무 일이 없게만 한다 */
  disabled?: boolean;
  /** 삭제처럼 되돌릴 수 없는 일 */
  danger?: boolean;
  /** 그 카드에서 지금 할 일(저축하기·잔액 맞추기). 한 카드에 하나만 */
  accent?: boolean;
}

/** 카드 안의 조용한 버튼(수정·일시정지·잔액 갱신 …). 화면의 주 버튼이 아닌 모든 것 */
export default function QuietButton({ danger = false, accent = false, disabled = false, className = '', onClick, ...props }: QuietButtonProps) {
  const tone = QUIET_BTN[accent ? 'accent' : danger ? 'danger' : 'plain'];
  return (
    <button
      type="button"
      {...props}
      aria-disabled={disabled || undefined}
      onClick={disabled ? (event) => event.preventDefault() : onClick}
      className={`${tone} aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${className}`}
    />
  );
}

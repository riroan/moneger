import type { ButtonHTMLAttributes } from 'react';
import { QUIET_BTN } from './button-class';

interface QuietButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 삭제처럼 되돌릴 수 없는 일 */
  danger?: boolean;
  /** 그 카드에서 지금 할 일(저축하기·잔액 맞추기). 한 카드에 하나만 */
  accent?: boolean;
}

/** 카드 안의 조용한 버튼(수정·일시정지·잔액 갱신 …). 화면의 주 버튼이 아닌 모든 것 */
export default function QuietButton({ danger = false, accent = false, className = '', ...props }: QuietButtonProps) {
  const tone = QUIET_BTN[accent ? 'accent' : danger ? 'danger' : 'plain'];
  return <button type="button" {...props} className={`${tone} ${className}`} />;
}

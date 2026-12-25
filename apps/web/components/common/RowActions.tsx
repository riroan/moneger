import type { ReactNode } from 'react';
import QuietButton from './QuietButton';

interface RowActionsProps {
  /** 화면 읽기에서 어느 줄의 버튼인지 알 수 있게 */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
  /** 그 목록만의 일(만기 연장·잔액 갱신·일시정지 …). 수정 앞에 온다 */
  children?: ReactNode;
}

/** 펼친 줄의 버튼: 그 목록만의 일 → 수정 → 오른쪽 끝에 삭제. 어느 목록에서나 같은 자리다 */
export default function RowActions({ name, onEdit, onDelete, children }: RowActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <QuietButton aria-label={`${name} 수정`} onClick={onEdit}>수정</QuietButton>
      <QuietButton danger className="ml-auto" aria-label={`${name} 삭제`} onClick={onDelete}>삭제</QuietButton>
    </div>
  );
}

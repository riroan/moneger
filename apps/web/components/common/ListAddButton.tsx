import type { ReactNode } from 'react';
import { FaPlus } from 'react-icons/fa';

interface ListAddButtonProps {
  onClick: () => void;
  /** 화면 읽기 프로그램용 이름. '추가'만으로는 무엇을 더하는지 알 수 없다 */
  label: string;
  /** 더 담을 수 없으면 버튼 대신 이유를 보여 준다. 다 적고 저장할 때 막히지 않게 */
  isFull?: boolean;
  children?: ReactNode;
}

/** 목록 카드 머리글 오른쪽의 '+ 추가' */
export default function ListAddButton({ onClick, label, isFull = false, children = '추가' }: ListAddButtonProps) {
  if (isFull) return <span className="shrink-0 text-xs sm:text-sm text-text-muted">최대 개수입니다</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tap-target flex shrink-0 cursor-pointer items-center gap-1 text-xs text-text-muted transition-colors hover:text-text-secondary sm:text-sm"
    >
      <FaPlus className="text-xs" /> {children}
    </button>
  );
}

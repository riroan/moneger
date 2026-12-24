interface LoadMoreProps {
  onClick: () => void;
  isLoading?: boolean;
  /** '더 보기 5/33' — 얼마나 남았는지 아는 목록에서 */
  shown?: number;
  total?: number;
}

/** 목록 끝에서 다음 쪽을 붙이는 버튼 */
export default function LoadMore({ onClick, isLoading = false, shown, total }: LoadMoreProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLoading}
      className="min-h-11 w-full cursor-pointer text-sm text-text-muted tabular-nums transition-colors hover:text-text-secondary disabled:opacity-50"
    >
      {isLoading ? '불러오는 중…' : total ? `더 보기 ${shown}/${total}` : '더 보기'}
    </button>
  );
}

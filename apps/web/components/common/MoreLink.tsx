/** 카드 제목 오른쪽의 '전체보기 →'. 아직 비어 있으면 '등록 →'처럼 할 일로 바꾼다 */
export default function MoreLink({ label, onClick, children = '전체보기' }: { label: string; onClick: () => void; children?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tap-target cursor-pointer whitespace-nowrap text-xs text-text-muted transition-colors hover:text-text-secondary sm:text-sm"
    >
      {children} →
    </button>
  );
}

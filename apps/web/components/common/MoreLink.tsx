/** 카드 제목 오른쪽의 '전체보기 →' */
export default function MoreLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tap-target cursor-pointer whitespace-nowrap text-xs text-text-muted transition-colors hover:text-text-secondary sm:text-sm"
    >
      전체보기 →
    </button>
  );
}

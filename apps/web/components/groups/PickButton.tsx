/** 목록 머리글의 '+ 추가' 옆. 이미 적은 내역을 골라 넣는 시트를 연다 */
export default function PickButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tap-target shrink-0 cursor-pointer text-xs text-text-muted transition-colors hover:text-text-secondary sm:text-sm"
    >
      적은 내역 넣기
    </button>
  );
}

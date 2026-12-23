import Link from 'next/link';

interface FirstRecordCardProps {
  onAdd: () => void;
  /** 계좌 기능을 쓸 수 있을 때만 '통장 잔액부터'를 권한다 */
  canUseAccounts: boolean;
}

/** 기록이 하나도 없는 사람의 홈. '없습니다' 카드 세 장 대신 할 일 하나를 보여 준다 */
export default function FirstRecordCard({ onAdd, canUseAccounts }: FirstRecordCardProps) {
  return (
    <section className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 animate-[fadeIn_0.2s_ease-out] sm:rounded-[20px]">
      <h2 className="text-lg font-semibold text-text-primary">첫 내역을 기록해보세요</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-text-secondary break-keep">
        오늘 쓴 돈 하나만 적어도 남은 돈과 카테고리별 지출을 바로 보여줍니다.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 min-h-12 w-full rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue font-semibold text-bg-primary cursor-pointer"
      >
        내역 추가
      </button>
      {canUseAccounts && (
        <Link href="/accounts" className="mt-1 flex min-h-11 items-center justify-center text-sm font-medium text-text-secondary">
          통장 잔액부터 맞추기
        </Link>
      )}
    </section>
  );
}

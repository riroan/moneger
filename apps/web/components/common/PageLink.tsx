import Link from 'next/link';

/** 제목 줄에서 짝이 되는 화면으로 가는 버튼(월간 ↔ 연간). 이름은 가는 화면의 이름 그대로 */
export default function PageLink({ href, label, short }: { href: string; label: string; /** 360px 미만에서만 쓰는 줄인 이름 */ short?: string }) {
  return (
    <Link
      href={href}
      aria-label={short && label}
      className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[12px] border border-[var(--border)] bg-bg-card px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary"
    >
      {short ? (
        <>
          <span className="hidden min-[360px]:inline">{label}</span>
          <span className="min-[360px]:hidden">{short}</span>
        </>
      ) : (
        label
      )}
    </Link>
  );
}

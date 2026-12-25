import Link from 'next/link';
import { MdChevronRight } from 'react-icons/md';

/** 숫자 줄을 눌러 갈 곳. 이름은 화면 읽기용('11월 지출 내역 보기') */
export type RowTarget = { label: string } & ({ href: string; onClick?: undefined } | { onClick: () => void; href?: undefined });

/** 이 화살표가 줄을 덮으므로, 줄에는 이 클래스가 있어야 한다 */
export const GO_ROW = 'relative transition-opacity has-[:is(a,button):active]:opacity-70';

/**
 * 요약 줄 끝의 화살표. 줄 전체를 누를 수 있게 덮는다 —
 * dl 안에는 dt·dd만 둘 수 있어 줄을 버튼으로 감싸면 화면 읽기에서 이름과 값의 짝이 풀린다.
 */
export default function RowGo({ label, href, onClick }: RowTarget) {
  const cover = 
    '-mr-1 block cursor-pointer text-lg text-text-muted transition-colors hover:text-text-primary focus-visible:outline-none after:absolute after:-inset-x-2 after:inset-y-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent-blue';
  const icon = <MdChevronRight aria-hidden />;
  return href ? (
    <Link href={href} aria-label={label} className={cover}>{icon}</Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={cover}>{icon}</button>
  );
}

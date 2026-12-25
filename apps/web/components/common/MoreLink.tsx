import Link from 'next/link';
import { CARD_ACTION } from './CardAction';

interface MoreLinkProps {
  href: string;
  label: string;
  /** 옮기기 전에 할 일(걸어 둔 조건 지우기) */
  onClick?: () => void;
  children?: string;
}

/** 카드 제목 오른쪽의 '전체 보기 →'. 아직 비어 있으면 '등록 →'처럼 할 일로 바꾼다. 화면을 옮기므로 버튼이 아니라 링크 */
export default function MoreLink({ href, label, onClick, children = '전체 보기' }: MoreLinkProps) {
  return (
    <Link href={href} onClick={onClick} aria-label={label} className={CARD_ACTION}>
      {`${children} →`}
    </Link>
  );
}

import { CardAction } from '@/components/common';

/** 목록 머리글의 '+ 추가' 옆. 이미 적은 내역을 골라 넣는 시트를 연다 */
export default function PickButton({ onClick }: { onClick: () => void }) {
  return <CardAction onClick={onClick}>적은 내역 넣기</CardAction>;
}

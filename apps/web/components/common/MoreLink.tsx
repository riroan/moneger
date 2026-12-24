import CardAction from './CardAction';

/** 카드 제목 오른쪽의 '전체 보기 →'. 아직 비어 있으면 '등록 →'처럼 할 일로 바꾼다 */
export default function MoreLink({ label, onClick, children = '전체 보기' }: { label: string; onClick: () => void; children?: string }) {
  return (
    <CardAction onClick={onClick} aria-label={label}>
      {`${children} →`}
    </CardAction>
  );
}

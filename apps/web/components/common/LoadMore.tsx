import QuietButton from './QuietButton';

interface LoadMoreProps {
  onClick: () => void;
  isLoading?: boolean;
  /** '더 보기 5/33' — 얼마나 남았는지 아는 목록에서 */
  shown?: number;
  total?: number;
  /** '더 보기'가 아닌 말이 필요할 때('전체 12건 보기') */
  children?: string;
}

/** 목록 끝의 버튼. 접힌 줄을 펴는 'N개 더 보기'와 같은 모양이다 */
export default function LoadMore({ onClick, isLoading = false, shown, total, children }: LoadMoreProps) {
  return (
    <QuietButton onClick={onClick} disabled={isLoading} className="mt-3 w-full tabular-nums">
      {isLoading ? '불러오는 중…' : children ?? (total ? `더 보기 ${shown}/${total}` : '더 보기')}
    </QuietButton>
  );
}

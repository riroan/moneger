/** 선 그래프에서 이번 달은 아직 덜 적힌 것이라 뚝 떨어진다. 갑자기 덜 쓴 것으로 읽히지 않게 밝힌다 */
export default function OngoingMonthNote({ month }: { month: number }) {
  return <p className="mt-3 text-xs text-text-muted">{month}월은 아직 진행 중입니다</p>;
}

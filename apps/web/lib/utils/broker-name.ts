/** 화면에 보이는 증권사 이름. KIS·TOSS는 내부 코드라 그대로 보이지 않는다. */
export function brokerName(broker: string): string {
  if (broker === 'KIS') return '한국투자증권';
  if (broker === 'TOSS') return '토스증권';
  return broker;
}

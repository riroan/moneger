const LIMIT = 999;

/**
 * 비율 글자. 분모가 아주 작으면(이자 몇 원만 들어온 달의 저축률 등) '-24509384.1%'처럼 뜻도 없고 화면도 넘치는 값이 나와
 * 세 자리를 넘으면 '999% 초과'로 줄인다.
 */
export function percentText(value: number, { digits = 0, signed = false }: { digits?: number; signed?: boolean } = {}): string {
  if (value > LIMIT) return `${signed ? '+' : ''}${LIMIT}% 초과`;
  if (value < -LIMIT) return `-${LIMIT}% 미만`;
  const text = value.toFixed(digits);
  // -0.0% 방지
  if (Number(text) === 0) return `${(0).toFixed(digits)}%`;
  return `${signed && value > 0 ? '+' : ''}${text}%`;
}

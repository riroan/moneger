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

/** 견준 크기를 말로: '17% 적음'. +/-와 빨강·초록만으로는 좋은지 나쁜지 읽어 내야 한다 */
export function moreOrLess(pct: number): string {
  const size = Math.round(Math.abs(pct));
  if (size === 0) return '비슷';
  return `${size > LIMIT ? '훨씬' : `${size}%`} ${pct > 0 ? '많음' : '적음'}`;
}

/** 무엇과 견줬는지: '지난달보다', 비슷하면 '지난달과' */
export function comparedTo(name: string, pct: number): string {
  if (Math.round(Math.abs(pct)) > 0) return `${name}보다`;
  const hasFinal = (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0;
  return `${name}${hasFinal ? '과' : '와'}`;
}

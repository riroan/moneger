import { formatCurrency } from '@moneger/shared';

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

/**
 * 얼마나 찼는지(저축 진행률·예산 사용률)를 정수로. 반올림이 100%를 넘나들지 않게 한다 —
 * 99.6%를 '100%'로 적으면 다 모은 목표가 '이번 달 더 필요'라고 했고, 넘긴 예산은 '100% 사용'이라고 했다.
 */
export function filledPercent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  const rounded = Math.round((part / whole) * 100);
  if (part < whole) return Math.min(rounded, 99);
  return part > whole ? Math.max(rounded, 101) : 100;
}

/** 예산을 얼마나 썼는지: '42% 사용' */
export const usedText = (percent: number): string => (percent > LIMIT ? percentText(percent) : `${percent}% 사용`);

/** 전체에서 차지하는 몫. 조금이라도 있으면 '0%'라고 하지 않고, 다른 것이 섞여 있으면 '100%'라고 하지 않는다 */
export function shareText(ratio: number): string {
  if (ratio > 0 && ratio < 1) return '1% 미만';
  return percentText(ratio < 100 ? Math.min(ratio, 99) : ratio);
}

/** 견준 크기를 말로: '17% 적음'. +/-와 빨강·초록만으로는 좋은지 나쁜지 읽어 내야 한다 */
export function moreOrLess(pct: number): string {
  const size = Math.round(Math.abs(pct));
  if (size === 0) return '비슷';
  return `${size > LIMIT ? '훨씬' : `${size}%`} ${pct > 0 ? '많음' : '적음'}`;
}

/** 견준 금액을 말로: '₩100,000 적음' */
export const moreOrLessAmount = (diff: number): string => `${formatCurrency(Math.abs(diff))} ${diff > 0 ? '많음' : '적음'}`;

/** 문장 끝에 쓸 때: '17% 적습니다' */
export const moreOrLessSentence = (pct: number): string => moreOrLess(pct).replace(/슷$/, '슷합니다').replace(/음$/, '습니다');

/** 무엇과 견줬는지: '지난달보다', 비슷하면 '지난달과' */
export function comparedTo(name: string, pct: number): string {
  if (Math.round(Math.abs(pct)) > 0) return `${name}보다`;
  const hasFinal = (name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0;
  return `${name}${hasFinal ? '과' : '와'}`;
}

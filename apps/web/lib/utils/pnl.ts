import { formatSignedCurrency } from '@moneger/shared';

// 부호 우선 금액 표기(`+₩1,000`/`-₩1,000`/`₩0`)의 단일 구현은 @moneger/shared 에 있다.
// 기존 import 경로를 유지하려고 여기서 재수출한다.
export { formatSignedCurrency as signedCurrency };

// 평가손익 표시 컨벤션 (한국 증시 관습): 수익(>0)=빨강(coral)▲, 손실(<0)=파랑(blue)▼, 0=중립·.
// 색만으로 의미를 전달하지 않도록 마크(▲/▼)와 부호(+/-)를 항상 병행한다(a11y).
// InvestmentsTab·SavingsTab 등 평가손익을 표시하는 모든 곳에서 공용으로 쓴다.

export function pnlClass(v: number): string {
  return v > 0 ? 'text-accent-coral' : v < 0 ? 'text-accent-blue' : 'text-text-muted';
}

export function pnlMark(v: number): string {
  return v > 0 ? '▲' : v < 0 ? '▼' : '·';
}

export function signedPercent(rate: number): string {
  const pct = rate * 100;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

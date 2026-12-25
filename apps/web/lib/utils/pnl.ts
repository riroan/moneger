import { formatSignedCurrency } from '@moneger/shared';

// 부호 우선 금액 표기(`+₩1,000`/`-₩1,000`/`₩0`)의 단일 구현은 @moneger/shared 에 있다.
// 기존 import 경로를 유지하려고 여기서 재수출한다.
export { formatSignedCurrency as signedCurrency };

// 평가손익 표시 컨벤션 (한국 증시 관습): 수익(>0)=빨강(coral), 손실(<0)=파랑(blue), 0=중립.
// 색만으로 의미를 전달하지 않도록 부호(+/-)를 항상 붙인다(a11y). 화살표까지 달면 같은 말이 세 번이다.
// InvestmentsTab·SavingsTab 등 평가손익을 표시하는 모든 곳에서 공용으로 쓴다.

export function pnlClass(v: number): string {
  return v > 0 ? 'text-accent-coral' : v < 0 ? 'text-accent-blue' : 'text-text-muted';
}

/** 늘면 좋은 돈(자산·남은 돈·수입). 증권 손익과 색이 다르다: 늘면 민트, 줄면 코랄 */
export function gainClass(v: number | null | undefined): string {
  return !v ? 'text-text-muted' : v > 0 ? 'text-accent-mint' : 'text-accent-coral';
}

export function signedPercent(rate: number): string {
  const pct = rate * 100;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

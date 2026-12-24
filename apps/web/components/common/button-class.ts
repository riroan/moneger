// 서버에서 그리는 화면(없는 주소·약관)과 <a>에도 쓰도록 'use client' 파일과 따로 둔다
const PRESS = 'cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const BTN = `inline-flex min-h-11 items-center justify-center rounded-[12px] text-center text-base font-medium ${PRESS}`;
const GRADIENT = 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary';

/** 화면·시트의 주 버튼(높이 52px). 시트 아래처럼 나란히 놓이면 폭을 나눠 갖는다 */
export const PRIMARY_BTN = `${BTN} flex-1 p-3.5 ${GRADIENT} hover:shadow-lg`;
export const SECONDARY_BTN = `${BTN} flex-1 bg-bg-secondary p-3.5 text-text-primary hover:bg-bg-card-hover`;
/** 되돌릴 수 없는 일을 시작하는 버튼. 글자색으로만 알린다 — 테두리까지 빨가면 저장 버튼보다 눈에 띈다 */
export const DANGER_BTN = `${BTN} bg-bg-secondary px-4 py-3.5 text-accent-coral hover:bg-accent-coral/15`;
/** 확인 창에서 정말로 지우는 버튼 */
export const CONFIRM_DANGER_BTN = `${BTN} flex-1 bg-accent-coral p-3.5 text-bg-primary hover:shadow-lg`;

const SMALL = `inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-[12px] px-4 text-sm font-medium ${PRESS}`;
/** 머리글 안의 작은 버튼(높이 44px) */
export const PRIMARY_BTN_SM = `${SMALL} ${GRADIENT} hover:shadow-lg`;
export const SECONDARY_BTN_SM = `${SMALL} border border-[var(--border)] bg-bg-card text-text-primary hover:bg-bg-card-hover`;

const QUIET = `inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-sm font-medium ${PRESS}`;
/** 카드 안의 조용한 버튼 — 보통은 QuietButton으로 쓴다 */
export const QUIET_BTN = {
  plain: `${QUIET} bg-bg-secondary text-text-secondary hover:bg-bg-card-hover hover:text-text-primary`,
  danger: `${QUIET} bg-bg-secondary text-accent-coral hover:bg-bg-card-hover`,
  accent: `${QUIET} bg-accent-blue/15 text-accent-blue hover:bg-accent-blue/25`,
};

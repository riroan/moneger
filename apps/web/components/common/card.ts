/** 카드 테두리만. 안쪽 여백을 줄마다 따로 잡는 곳(설정의 줄 목록, 랜딩)에서 쓴다 */
export const CARD_FRAME = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card lg:rounded-[20px]';

/** 화면 가운데에 뜨는 확인 창 */
export const DIALOG = 'm-5 w-full rounded-[24px] border border-[var(--border)] bg-bg-card p-5 outline-none sm:p-6';

/** 모든 화면의 카드. 여백이 한 곳에 있어야 위아래 카드의 제목 시작선이 맞는다 */
export const CARD = `${CARD_FRAME} p-4 lg:p-5`;

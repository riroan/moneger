export const OFFLINE_ERROR = '인터넷 연결을 확인해주세요';
export const SLOW_ERROR = '연결이 느립니다. 다시 시도해주세요';
export const SIGNED_OUT_ERROR = '로그인이 풀렸습니다. 다시 로그인해주세요';
/** 휴대폰에서 지운 것을 열려 있던 컴퓨터 화면에서 고칠 때. '수정하지 못했습니다'만으로는 계속 다시 누른다 */
export const GONE_ERROR = '이미 삭제된 항목입니다';

const HANGUL = /[가-힣]/;

/**
 * 실패를 사용자에게 보일 문장으로. 서버와 브라우저의 영어 원문('Group not found', 'Failed to fetch')은
 * 보여 주지 않고 fallback으로 바꾼다. 우리말 이유('이미 존재하는 그룹 이름입니다')는 그대로 둔다.
 * error에는 응답의 error 문자열이나 catch로 잡은 값을 넘긴다.
 */
export function errorText(error: unknown, fallback: string): string {
  // fetch는 연결이 끊기면 TypeError를 던진다
  if (error instanceof TypeError) return OFFLINE_ERROR;
  // 시간제한(time-limit.ts)에 걸렸을 때. 사파리의 DOMException은 Error가 아닐 수 있어 이름으로 본다
  if ((error as { name?: string } | null)?.name === 'TimeoutError') return SLOW_ERROR;
  const message = error instanceof Error ? error.message : error;
  // 세션이 끝났을 때 서버가 주는 이유(auth-handler). '다시 시도'해도 풀리지 않으므로 할 일을 알려 준다
  if (message === 'Unauthorized') return SIGNED_OUT_ERROR;
  if (typeof message === 'string' && message !== 'User not found' && /not found$/.test(message)) return GONE_ERROR;
  return typeof message === 'string' && HANGUL.test(message) ? message : fallback;
}

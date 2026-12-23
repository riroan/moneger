/** bcrypt는 72바이트 뒤를 버린다 — 긴 비밀번호의 뒷부분이 틀려도 로그인되므로 거기까지만 받는다 */
const MAX_BYTES = 72;

/** 가입·비밀번호 변경 화면과 서버가 같이 쓰는 규칙 안내 */
export const PASSWORD_HINT = '8자 이상, 숫자+영문+특수문자 조합';

/**
 * 새로 정하는 비밀번호 검사. 문제가 있으면 이유, 없으면 null.
 * 로그인에는 쓰지 않는다 — 예전 규칙으로 만든 비밀번호로 들어오지 못하게 된다.
 */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < 8) return '비밀번호는 최소 8자 이상이어야 합니다';
  if (!/[0-9]/.test(password) || !/[a-zA-Z]/.test(password) || !/[^a-zA-Z0-9\s]/.test(password)) {
    return '숫자, 영문, 특수문자를 모두 포함해야 합니다';
  }
  if (new TextEncoder().encode(password).length > MAX_BYTES) return '비밀번호가 너무 깁니다. 영문과 숫자 기준 72자까지 쓸 수 있습니다';
  return null;
}

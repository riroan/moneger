import { ONCE_HEADER } from '@/lib/constants';
import { tellOtherTabs } from './tab-sync';
import { SAVE_LIMIT_MS, withTimeLimit } from './time-limit';

/** 이 시간이 지나 같은 내용을 또 적으면 새 기록으로 본다(같은 커피를 다시 산 것) */
const RETRY_MS = 5 * 60_000;

/** 답을 받지 못한 마지막 저장 — 서버에는 적혔을 수도 있다 */
let unanswered: { key: string; id: string; at: number } | null = null;

/**
 * 새로 적는 요청(POST). 지하철에서 저장이 서버에 닿고 답만 끊기면 '실패했습니다'를 보고 한 번 더 눌러 두 번 적혔다.
 * 요청마다 번호를 붙이고, 답을 못 받은 뒤 같은 내용을 다시 보내면 같은 번호를 쓴다 — 서버는 같은 번호를 한 번만 적는다.
 */
export async function postOnce(url: string, data: unknown, limitMs = SAVE_LIMIT_MS): Promise<Response> {
  const body = JSON.stringify(data);
  const key = `${url} ${body}`;
  const isRetry = unanswered?.key === key && Date.now() - unanswered.at < RETRY_MS;
  // https가 아닌 주소(개발 중 휴대폰으로 연 IP)에는 randomUUID가 없다 — 번호 없이 보낸다
  const id = isRetry ? unanswered!.id : crypto.randomUUID?.();
  if (id) unanswered = { key, id, at: Date.now() };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(id && { [ONCE_HEADER]: id }) },
    body,
    signal: withTimeLimit(limitMs),
  });
  // 중간 서버가 대신 답한 오류(502·504)면 적혔는지 알 수 없다
  if (response.status < 500 && unanswered?.id === id) unanswered = null;
  if (response.ok) tellOtherTabs('changed');
  return response;
}

/** 항목 id → 고친 값을 보냈는데 답을 받지 못한 칸. 서버에는 이미 바뀌었을 수도 있다 */
const unsureFields = new Map<string, Set<string>>();

/**
 * 창을 연 뒤 바꾼 값만. 다 보내면 휴대폰에서 방금 고친 금액을, 이름만 바꾼 컴퓨터 화면이 옛 금액으로 되돌렸다.
 * 답을 못 받은 칸은 창을 열 때의 값으로 되돌려 놓았어도 보낸다 — 빼면 저장됐다고 닫히고 서버에는 끊긴 저장의 값이 남았다.
 * 비어 있는 값은 null이든 ''이든 같다. before는 data와 같은 모양(날짜는 'YYYY-MM-DD')으로 준다
 */
export function changedFields<T extends object>(before: Partial<Record<keyof T, unknown>> & { id: string }, data: T): Partial<T> {
  const isSame = (key: keyof T) => (before[key] ?? '') === (data[key] ?? '') && !unsureFields.get(before.id)?.has(key as string);
  return Object.fromEntries(Object.entries(data).filter(([key]) => !isSame(key as keyof T))) as Partial<T>;
}

/** 추가와 수정을 같이 쓰는 창의 저장. 고치던 항목이 없으면 추가(postOnce), 있으면 바꾼 값만 보낸다 */
export function saveItem<T extends object>(url: string, before: (Partial<Record<keyof T, unknown>> & { id: string }) | null, data: T): Promise<Response> {
  return before ? send(`${url}/${before.id}`, 'PATCH', changedFields(before, data)) : postOnce(url, data);
}

/**
 * 저장·수정·삭제 요청은 모두 이것으로 보낸다. 창마다 fetch를 적으면 시간 제한이나 다른 탭에 알리기를 빠뜨린다 —
 * 계좌 잔액을 고쳐도 나란히 띄운 자산 탭은 옛 금액 그대로였다.
 */
export async function send(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', data?: unknown, limitMs = SAVE_LIMIT_MS): Promise<Response> {
  if (method === 'POST') return postOnce(url, data, limitMs);
  const itemId = url.split('/').at(-1)!;
  const unsure = [...(unsureFields.get(itemId) ?? [])];
  const sent = Object.keys(data ?? {});
  unsureFields.set(itemId, new Set([...unsure, ...sent]));
  const response = await fetch(url, {
    method,
    ...(data !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
    signal: withTimeLimit(limitMs),
  });
  // 거절되면 이번에 보낸 것은 적히지 않았지만, 그 앞에 끊긴 저장은 여전히 모른다
  if (response.status < 500) unsureFields.set(itemId, new Set(response.ok ? unsure.filter((key) => !sent.includes(key)) : unsure));
  if (response.ok) tellOtherTabs('changed');
  return response;
}

/** 이 화면이 뒤처져서 거절됐다 — 이미 지워졌거나(404) 이미 있다(409). 다른 기기에서 바꾼 것이다 */
export const isOutdatedError = (error: unknown): boolean => [404, 409].includes((error as { status?: number } | null)?.status ?? 0);

/** 서버가 듣고 거절했다 — 연결이 끊긴 것과 달리 그대로 다시 보내도 같다 */
export const isRefusedError = (error: unknown): boolean => Math.floor(((error as { status?: number } | null)?.status ?? 0) / 100) === 4;

/** 거절된 답이면 그 이유로 던지고, 됐으면 data를 준다. 됐다는 답이 왔으면 본문을 받다 끊겨도 저장된 것이다 */
export async function unwrap<T = unknown>(response: Response): Promise<T> {
  const json = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(json?.error), { status: response.status });
  return json?.data;
}

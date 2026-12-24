import { errorText } from './error-text';

/** 선택 칸에서 바로 만들기(카테고리·그룹). 못 만들면 보여 줄 이유를 담아 던진다 */
export async function createItem<T>(url: string, body: object, failure: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errorText(json?.error, failure));
  return json.data;
}

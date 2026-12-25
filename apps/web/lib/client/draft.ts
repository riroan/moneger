/**
 * 적다 만 내역. 은행 앱에서 금액을 보고 오는 사이 iPhone이 이 앱을 메모리에서 내리면 적던 것이 사라졌다.
 * 금액을 기기에 남기지 않는 것이 원칙이라, 적던 시트를 둔 채 앱이 가려진 동안에만 두고 돌아오면 바로 지운다.
 * 지우지 못하고 닫혔으면 다음에 열 때 한 번 꺼내 쓰고 지운다(30분이 지났으면 버린다).
 */
const KEY = 'moneger.draft';
const MAX_AGE_MS = 30 * 60_000;

export interface TransactionDraft {
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  description: string;
  categoryId: string;
  groupId: string;
  date: string;
  /** 위시리스트에서 산 것을 적던 중이면 그 물건 */
  wishlistItemId?: string;
}

export function saveDraft(userId: string, draft: TransactionDraft, now: number = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, at: now, draft }));
  } catch {
    // 저장소가 막혔으면 이어 적기만 안 된다
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 위와 같다
  }
}

/** 꺼내면서 지운다. 다른 사람 것이거나 오래됐으면 null */
export function takeDraft(userId: string, now: number = Date.now()): TransactionDraft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    clearDraft();
    return saved?.userId === userId && now - saved.at < MAX_AGE_MS ? saved.draft : null;
  } catch {
    return null;
  }
}

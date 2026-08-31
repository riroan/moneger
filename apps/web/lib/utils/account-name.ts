/**
 * 증권 계좌를 화면에 뭐라고 부를지.
 *
 * `displayName`은 증권사가 준 값(대개 계좌번호)이고 **동기화마다 덮어써진다**
 * (`brokerage-snapshot.service.ts`의 upsert update절). 그래서 사용자가 붙인 이름은
 * `nickname`에 따로 두고, 표시할 때만 합친다. 이 규칙을 각자 다시 세우면
 * 어느 화면은 별명, 어느 화면은 계좌번호가 뜨게 된다.
 */
export function accountName(account: { nickname: string | null; displayName: string }): string {
  return account.nickname?.trim() || account.displayName;
}

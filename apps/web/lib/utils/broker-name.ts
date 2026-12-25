/** 화면에 보이는 증권사 이름. KIS·TOSS는 내부 코드라 그대로 보이지 않는다. */
export function brokerName(broker: string): string {
  if (broker === 'KIS') return '한국투자증권';
  if (broker === 'TOSS') return '토스증권';
  return broker;
}

/** 마지막 동기화가 왜 안 됐고(what) 무엇을 하면 되는지(todo). 서버는 사유를 내부 코드('auth' 등)로만 저장한다 */
export function syncFailure(reason: string | null, isNeverSynced = false): { what: string; todo: string } {
  switch (reason) {
    case 'auth':
      // 한국투자증권은 키가 멀쩡해도 1분 안에 다시 물으면 같은 코드로 거절한다
      return { what: '증권사가 키를 거절했습니다', todo: '1분쯤 뒤 다시 동기화하고, 계속되면 새 키를 입력해주세요' };
    case 'rate_limit':
      return { what: '요청이 몰려 증권사가 잠시 막았습니다', todo: '1분쯤 뒤 다시 동기화해주세요' };
    case 'upstream':
      // 키는 맞는데 계좌번호나 순번이 틀리면 증권사는 '서버 문제'와 가리지 않고 거절한다. 한 번도 못 받았으면 그쪽을 의심한다
      if (isNeverSynced) return { what: '증권사가 잔고를 보내지 않았습니다', todo: '1분쯤 뒤 다시 동기화하고, 계속되면 연결을 삭제하고 계좌 정보를 확인해 다시 연결해주세요' };
      return { what: '증권사 서버가 답하지 않았습니다', todo: '잠시 뒤 다시 동기화해주세요' };
    case 'network':
      return { what: '증권사 서버가 답하지 않았습니다', todo: '잠시 뒤 다시 동기화해주세요' };
    default:
      return { what: '마지막 동기화를 하지 못했습니다', todo: '잠시 뒤 다시 동기화해주세요' };
  }
}

interface SyncedConnection {
  broker: string;
  status: string;
  accounts?: Array<{ asOf: string | null }>;
}

/**
 * 다른 곳보다 묵은 값이거나 동기화하지 못한 증권사. 합계 옆의 기준 시각은 가장 최근 것이라,
 * 말하지 않으면 며칠 끊긴 곳의 잔고도 오늘 값으로 읽힌다. day는 묵었을 때만.
 */
export function brokersBehind(connections: SyncedConnection[]): { name: string; day: string | null; failed: boolean }[] {
  const dayOf = (at: number) => new Date(at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'short', day: 'numeric' });
  const synced = connections.map((c) => Math.max(0, ...(c.accounts ?? []).map((a) => (a.asOf ? new Date(a.asOf).getTime() : 0))));
  const latest = Math.max(0, ...synced);
  return connections
    .map((c, i) => ({
      name: brokerName(c.broker),
      day: synced[i] > 0 && dayOf(synced[i]) !== dayOf(latest) ? dayOf(synced[i]) : null,
      failed: c.status === 'ERROR',
    }))
    .filter((c) => c.day !== null || c.failed);
}

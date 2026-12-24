/**
 * 지난번 홈에 무엇이 있었는지(있다/없다와 높이, 고른 보기만). 숫자가 오기 전에 그만큼 자리를 비워 두어 화면이 밀리지 않게 한다.
 * 금액·이름은 넣지 않는다.
 */
const KEY = 'moneger.home.layout';

export interface HomeLayout {
  hasBudget: boolean;
  /** 곧 나갈 고정비 알림의 높이(px). 없었으면 0 */
  alertHeight: number;
  /** 카테고리 차트와 달력 중 마지막에 고른 것 */
  chartView: 'category' | 'calendar';
  /** 지난해 기록이 있는가 */
  hasLastYear: boolean;
}

const FIRST_VISIT: HomeLayout = { hasBudget: true, alertHeight: 0, chartView: 'category', hasLastYear: false };

export function readHomeLayout(): HomeLayout {
  try {
    return { ...FIRST_VISIT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return FIRST_VISIT;
  }
}

export function writeHomeLayout(part: Partial<HomeLayout>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readHomeLayout(), ...part }));
  } catch {
    // 저장소가 막히면 처음 온 것처럼 그린다
  }
}

/**
 * 지난번 홈에 무엇이 있었는지(있다/없다와 줄 수만). 숫자가 오기 전에 그만큼 자리를 비워 두어 화면이 밀리지 않게 한다.
 * 금액·이름은 넣지 않는다.
 */
const KEY = 'moneger.home.layout';

export interface HomeLayout {
  hasBudget: boolean;
  alertLines: number;
}

const FIRST_VISIT: HomeLayout = { hasBudget: true, alertLines: 0 };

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

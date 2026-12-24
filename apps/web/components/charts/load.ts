/** 차트 코드(약 100K)는 따로 받는다. 여러 번 불러도 한 번만 받는다 */
export const loadCharts = () => import('./charts');

/** 첫 화면이 끝나고 손이 빌 때 차트 코드를 미리 받는다. 데이터 절약을 켠 사람에게는 하지 않는다. */
export function preloadCharts() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!connection?.saveData) void loadCharts().catch(() => {});
}

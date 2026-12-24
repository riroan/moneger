import { BOOT_FETCH_SCRIPT, bootFetch } from '../boot';
import { assetReportUrl, currentMonthKey } from '../asset-report-url';

/** 첫 HTML의 스크립트를 그 화면에서 실행한 것처럼 돌려 부른 주소를 모은다 */
function boot(path: string, features: string[], today = '2026-03-05T10:00:00') {
  jest.useFakeTimers().setSystemTime(new Date(today));
  window.history.replaceState(null, '', path);
  const called: string[] = [];
  global.fetch = jest.fn((url: string) => {
    called.push(url);
    return Promise.resolve({ ok: true, url } as Response);
  }) as unknown as typeof fetch;
  new Function('s', BOOT_FETCH_SCRIPT)({ userId: 'u1', features });
  return called;
}

afterEach(() => {
  jest.useRealTimers();
  delete window.__boot;
});

describe('첫 스크립트가 먼저 부르는 데이터', () => {
  it('해·달·사용자를 채워 화면이 쓰는 주소와 같게 부른다', () => {
    expect(boot('/', [])).toContain('/api/dashboard/bootstrap?year=2026&month=3&recentLimit=10');
    expect(boot('/transactions', [])).toContain('/api/categories?userId=u1');
    expect(boot('/assets', ['ASSETS'])).toContain(assetReportUrl(currentMonthKey()));
    expect(boot('/assets/year', ['ASSETS'])).toContain('/api/assets/monthly-report?month=2026-03&range=3');
    expect(boot('/analytics/year', ['ANALYTICS'])).toContain('/api/analytics/year?year=2026');
    // 1월에는 막 끝난 지난해부터 연다(useShownYear)
    expect(boot('/assets/year', ['ASSETS'], '2027-01-03T10:00:00')).toContain('/api/assets/monthly-report?month=2026-12&range=12');
    expect(boot('/analytics/year', ['ANALYTICS'], '2027-01-03T10:00:00')).toContain('/api/analytics/year?year=2026');
  });

  it('요금제에 없는 기능은 부르지 않는다', () => {
    expect(boot('/', ['GROUPS'])).toContain('/api/groups');
    expect(boot('/', [])).not.toContain('/api/groups');
  });

  it('걸러 들어온 화면은 세션과 요금제만, 세션을 쓰지 않는 화면은 아무것도 부르지 않는다', () => {
    const base = ['/api/auth/me', '/api/user/entitlements'];
    expect(boot('/transactions?type=EXPENSE', [])).toEqual(base);
    expect(boot('/groups/g1', ['GROUPS'])).toEqual(base);
    expect(boot('/terms', [])).toEqual([]);
    expect(boot('/nope', [])).toEqual([]);
  });

  it('먼저 부른 답은 한 번만 주고, 다음부터는 새로 부른다', async () => {
    const called = boot('/loans', ['ASSETS']);
    const count = called.length;
    expect((await bootFetch('/api/loans')).url).toBe('/api/loans');
    expect(called).toHaveLength(count);
    await bootFetch('/api/loans');
    expect(called).toHaveLength(count + 1);
  });

  it('먼저 부른 것이 실패했으면 새로 부른다', async () => {
    window.__boot = { '/api/loans': Promise.resolve(undefined) };
    global.fetch = jest.fn(() => Promise.resolve({ ok: true } as Response)) as unknown as typeof fetch;
    expect((await bootFetch('/api/loans')).ok).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

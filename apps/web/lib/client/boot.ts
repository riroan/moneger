import type { Feature } from '@/lib/entitlements';
import { watchSlow } from './slow-load';
import { LOAD_LIMIT_MS, withTimeLimit } from './time-limit';
import { KST_OFFSET_MS } from '@moneger/shared';

/**
 * 첫 HTML의 스크립트(app/layout.tsx)가 그 화면의 데이터를 먼저 부른다. JS가 준비된 뒤에 부르면 휴대폰에서
 * 0.4~0.7초를 그냥 기다렸다. 화면은 평소처럼 부르고, 같은 주소가 이미 떠나 있으면 그 답을 받아 간다(bootFetch).
 *
 * 주소는 화면이 쓰는 것과 글자까지 같아야 한다. 다르면 두 번 부르게 되므로 개발 중에는 콘솔로 알린다.
 * {y} 해, {m} 달(1~12), {mm} 두 자리 달,
 * {ry}·{rmm} 연 단위 화면이 처음 여는 해와 그 마지막 달(1월에는 지난해 12월 — hooks/useShownYear.ts),
 * {rn} 그 해의 달 수에 앞 해 12월을 더한 것(연간 자산이 견주는 기준), {uid} 사용자
 */
type BootRequest = string | [url: string, feature: Feature];

const EVERY_PAGE: BootRequest[] = ['/api/auth/me', '/api/user/entitlements'];
const REPORT = (range: string) => `/api/assets/monthly-report?month={y}-{mm}&range=${range}`;

/** 여기 있는 화면(과 /groups/…)만 부른다. 약관·처리방침·없는 주소는 세션을 쓰지 않아 받을 곳이 없다 */
const BOOT_REQUESTS: Record<string, BootRequest[]> = {
  '/': [
    '/api/dashboard/bootstrap?year={y}&month={m}&recentLimit=10',
    ['/api/recurring/summary', 'RECURRING'],
    ['/api/groups', 'GROUPS'],
    ['/api/brokerage/overview', 'BROKERAGE'],
  ],
  '/transactions': [
    '/api/transactions?sort=recent&includeSavings=true&limit=20&withTotals=true',
    '/api/categories?userId={uid}',
    '/api/transactions/oldest-date',
  ],
  '/assets': [
    [REPORT('6'), 'ASSETS'],
    ['/api/assets/ai-summary?month={y}-{mm}', 'AI_SUMMARY'],
  ],
  '/assets/year': [['/api/assets/monthly-report?month={ry}-{rmm}&range={rn}', 'ASSETS']],
  '/analytics': [
    ['/api/analytics?months=6', 'ANALYTICS'],
    [REPORT('6'), 'ASSETS'],
  ],
  '/analytics/year': [['/api/analytics/year?year={ry}', 'ANALYTICS']],
  '/recurring': [
    ['/api/recurring', 'RECURRING'],
    ['/api/recurring/summary', 'RECURRING'],
  ],
  '/savings': [
    ['/api/savings', 'SAVINGS'],
    ['/api/brokerage/overview', 'BROKERAGE'],
  ],
  '/groups': [['/api/groups', 'GROUPS']],
  '/accounts': [
    ['/api/accounts', 'ASSETS'],
    ['/api/savings', 'SAVINGS'],
  ],
  '/loans': [['/api/loans', 'ASSETS']],
  '/wishlist': [['/api/wishlist', 'WISHLIST']],
  '/investments': [['/api/brokerage/overview', 'BROKERAGE']],
  '/settings': [],
  '/assets/compare': [['/api/assets/compare/months', 'ASSETS']],
};

/** 첫 스크립트에 이어 붙이는 조각. `s`는 로그인 표시(SessionHint), 주소에 ?가 있으면 거른 화면이라 부르지 않는다 */
export const BOOT_FETCH_SCRIPT =
  `var n=new Date(Date.now()+${KST_OFFSET_MS}),y=n.getUTCFullYear(),m=n.getUTCMonth()+1,k=m==1?12:m,f=s.features||[],b=window.__boot={},p=location.pathname,` +
  `q=${JSON.stringify(BOOT_REQUESTS)}[p]||(p.indexOf('/groups/')==0&&[]);` +
  `q&&${JSON.stringify(EVERY_PAGE)}.concat(location.search?[]:q).forEach(function(r){` +
  `if(typeof r!='string'){if(f.indexOf(r[1])<0)return;r=r[0]}` +
  `r=r.replace('{y}',y).replace('{ry}',m==1?y-1:y).replace('{rmm}',('0'+k).slice(-2)).replace('{rn}',k+1).replace('{mm}',('0'+m).slice(-2)).replace('{m}',m).replace('{uid}',s.userId);` +
  `b[r]=fetch(r,{signal:AbortSignal.timeout?AbortSignal.timeout(${LOAD_LIMIT_MS}):null}).catch(function(){})})`;

declare global {
  interface Window {
    __boot?: Record<string, Promise<Response | void>>;
  }
}

/** GET 하나. 첫 스크립트가 먼저 부른 주소면 그 답을 한 번만 받아 간다. 그 요청이 실패했으면(매달려 있다 끊긴 것까지) 새로 부른다 */
export function bootFetch(url: string, init?: RequestInit): Promise<Response> {
  return watchSlow(url, fetchOnce(url, init));
}

async function fetchOnce(url: string, init?: RequestInit): Promise<Response> {
  const early = typeof window === 'undefined' ? undefined : window.__boot?.[url];
  if (early) {
    delete window.__boot![url];
    const response = await early;
    if (response) return response;
  }
  return fetch(url, { ...init, signal: withTimeLimit(LOAD_LIMIT_MS, init?.signal) });
}

if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  window.setTimeout(() => {
    const unused = Object.keys(window.__boot ?? {});
    if (unused.length > 0) console.warn('lib/client/boot.ts: 먼저 불렀지만 화면이 쓰지 않은 주소', unused);
  }, 10_000);
}

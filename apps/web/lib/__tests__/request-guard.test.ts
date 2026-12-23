import { NextRequest } from 'next/server';
import { clientIp, distinctIp, hasBearerSecret, rejectUnsafeRequest } from '../request-guard';

const req = (method: string, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/api/x', { method, headers });

describe('rejectUnsafeRequest', () => {
  it.each(['cross-site', 'same-site'])('%s에서 온 변경 요청은 거절', (site) => {
    expect(rejectUnsafeRequest(req('POST', { 'sec-fetch-site': site }))?.status).toBe(403);
    expect(rejectUnsafeRequest(req('DELETE', { 'sec-fetch-site': site }))?.status).toBe(403);
  });

  it('우리 화면, 주소창, 모바일 앱(헤더 없음), 조회는 통과', () => {
    expect(rejectUnsafeRequest(req('POST', { 'sec-fetch-site': 'same-origin' }))).toBeNull();
    expect(rejectUnsafeRequest(req('POST', { 'sec-fetch-site': 'none' }))).toBeNull();
    expect(rejectUnsafeRequest(req('POST'))).toBeNull();
    expect(rejectUnsafeRequest(req('GET', { 'sec-fetch-site': 'cross-site' }))).toBeNull();
  });

  it('너무 큰 본문은 읽기 전에 거절', () => {
    expect(rejectUnsafeRequest(req('POST', { 'content-length': '5000000' }))?.status).toBe(413);
  });
});

describe('clientIp', () => {
  it('프록시가 붙인 마지막 주소를 쓴다 — 앞쪽은 지어낼 수 있다', () => {
    expect(clientIp(req('POST', { 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(req('POST'))).toBeNull();
  });
});

describe('distinctIp', () => {
  it.each(['10.42.0.1', '172.16.0.1', '172.31.9.9', '192.168.0.8', '127.0.0.1', '::1', '::ffff:10.0.0.1', 'fd00::1'])(
    '%s는 사람을 가를 수 없는 내부 주소',
    (ip) => expect(distinctIp(req('POST', { 'x-forwarded-for': ip }))).toBeNull()
  );
  it.each(['203.0.113.9', '172.32.0.1', '100.1.1.1', '2001:db8::1', '::ffff:203.0.113.9'])('%s는 그대로', (ip) =>
    expect(distinctIp(req('POST', { 'x-forwarded-for': ip }))).toBe(ip)
  );
});

describe('hasBearerSecret', () => {
  it('맞는 값만 통과하고, 서버에 비밀값이 없으면 아무도 통과하지 못함', () => {
    expect(hasBearerSecret(req('POST', { authorization: 'Bearer abc' }), 'abc')).toBe(true);
    expect(hasBearerSecret(req('POST', { authorization: 'Bearer abd' }), 'abc')).toBe(false);
    expect(hasBearerSecret(req('POST', { authorization: 'abc' }), 'abc')).toBe(false);
    expect(hasBearerSecret(req('POST'), 'abc')).toBe(false);
    expect(hasBearerSecret(req('POST', { authorization: 'Bearer undefined' }), undefined)).toBe(false);
    expect(hasBearerSecret(req('POST', { authorization: 'Bearer ' }), '')).toBe(false);
  });
});

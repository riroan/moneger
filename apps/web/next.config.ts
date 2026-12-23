import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === 'development';

// 이 앱은 자기 주소 말고는 아무 데서도 받거나 보내지 않는다(글꼴도 직접 제공). 그대로 못 박아서,
// 혹시 스크립트가 끼어들어도 외부 스크립트를 부르거나 데이터를 밖으로 보내지 못하게 한다.
// script에 'unsafe-inline'이 남는 이유: Next가 화면마다 인라인 스크립트를 넣는다. 빼려면 모든 화면을 요청마다 새로 그려야 한다.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // http로 열면 브라우저가 무시하므로 로컬에는 영향이 없다
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // 그림이 모두 SVG라 변환 서버(/_next/image)를 쓰지 않는다. 취약점이 잦은 곳이라 아예 닫는다
  images: { unoptimized: true },
  async headers() {
    return [
      // /api/docs(개발 전용)만 외부 스크립트를 쓴다
      { source: isDev ? '/((?!api/docs).*)' : '/:path*', headers: securityHeaders },
      // 금액이 담긴 응답을 브라우저·중간 서버가 저장하지 않게
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
    ];
  },
  // 로컬 네트워크의 다른 기기(휴대폰 등)에서 dev 서버에 접속 허용.
  // Next dev는 이미 0.0.0.0에 바인딩되지만, 16부터 다른 호스트의 cross-origin
  // dev 요청을 차단하므로 LAN 대역을 허용 목록에 추가한다.
  allowedDevOrigins: ['192.168.0.8', '192.168.0.*'],
};

export default nextConfig;

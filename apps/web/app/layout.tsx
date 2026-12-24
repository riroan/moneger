import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ToastContainer } from "@/components/Toast";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { BOOT_FETCH_SCRIPT } from "@/lib/client/boot";

const notoSansKR = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  // weight를 적지 않으면 가변 폰트 — 굵기마다 따로 받던 조각(첫 화면 13개)이 한 벌로 준다
});

// 첫 그림 전에: 고른 테마(라이트 사용자가 검은 화면을 먼저 보지 않게)와
// '지난번 로그인' 표시(lib/client/session.ts — 홈이 랜딩 대신 앱 뼈대로 시작하게).
// 로그인돼 있었으면 그 화면의 데이터도 여기서 부른다(lib/client/boot.ts)
const BOOT_SCRIPT = `try{var d=document.documentElement;if(localStorage.getItem('theme')==='light')d.setAttribute('data-theme','light');var s=JSON.parse(localStorage.getItem('moneger.session'));if(s&&s.userId){d.setAttribute('data-signed-in','');${BOOT_FETCH_SCRIPT}}}catch(e){}`;

export const metadata: Metadata = {
  title: "Moneger - 스마트한 가계부",
  description: "머니플로우로 간편하게 관리하는 가계부 서비스",
  applicationName: "Moneger",
  appleWebApp: {
    capable: true,
    title: "Moneger",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    google: "HLbX_4Syh6kD_uuV07IHVQMAj7QKDzRv-Nx26eootXM",
    other: {
      "naver-site-verification": ["c5a71b4290225c3112e5e21411ab7541bc177a98"],
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e2e8f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body
        className={`${notoSansKR.variable} antialiased`}
        suppressHydrationWarning
      >
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <ThemeProvider>
          <ToastProvider>
            {children}
            <ToastContainer />
          </ToastProvider>
        </ThemeProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}

import type { ReactNode } from 'react';
import Image from 'next/image';

/** 앱 틀 없이 혼자 뜨는 안내 화면(없는 주소·화면 오류) */
export default function StatusPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />
      <main className="relative z-10 flex min-h-dvh items-center justify-center p-4">
        <div className="flex w-full max-w-sm flex-col items-center rounded-[20px] border border-[var(--border)] bg-bg-card px-5 py-8 text-center">
          <Image src="/logo.svg" alt="" width={48} height={48} className="h-12 w-12 rounded-[12px]" />
          <h1 className="mt-5 text-xl font-bold text-text-primary">{title}</h1>
          <p className="mt-2 text-sm text-text-secondary [word-break:keep-all]">{description}</p>
          <div className="mt-6 flex w-full flex-col gap-2.5">{children}</div>
        </div>
      </main>
    </>
  );
}

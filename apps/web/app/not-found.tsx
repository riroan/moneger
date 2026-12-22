import type { Metadata } from 'next';
import Link from 'next/link';
import StatusPage from '@/components/common/StatusPage';

export const metadata: Metadata = { title: '없는 화면 - Moneger' };

export default function NotFound() {
  return (
    <StatusPage title="찾는 화면이 없습니다" description="주소가 바뀌었거나 삭제된 화면입니다.">
      <Link
        href="/"
        className="flex min-h-12 w-full items-center justify-center rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue px-5 font-semibold text-bg-primary"
      >
        홈으로
      </Link>
    </StatusPage>
  );
}

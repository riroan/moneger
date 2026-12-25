import Link from 'next/link';
import StatusPage from '@/components/common/StatusPage';
import { PRIMARY_BTN } from '@/components/common/button-class';
import { named } from '@/lib/page-meta';

export const metadata = named('없는 화면');

export default function NotFound() {
  return (
    <StatusPage title="찾는 화면이 없습니다" description="주소가 바뀌었거나 삭제된 화면입니다">
      <Link
        href="/"
        className={PRIMARY_BTN}
      >
        홈으로
      </Link>
    </StatusPage>
  );
}

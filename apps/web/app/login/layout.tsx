import type { ReactNode } from 'react';
import { named } from '@/lib/page-meta';

export const metadata = named('로그인');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}

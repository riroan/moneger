import type { ReactNode } from 'react';
import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta('/loans');

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}

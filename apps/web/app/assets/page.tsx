'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AssetsPage from '@/components/assets/AssetsPage';

export default function AssetsRoutePage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ASSETS">
      {userId && <AssetsPage userId={userId} />}
    </MainLayout>
  );
}

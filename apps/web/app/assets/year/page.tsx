'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AssetYearPage from '@/components/assets/AssetYearPage';

export default function AssetYearRoutePage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ASSETS">
      {userId && <AssetYearPage userId={userId} />}
    </MainLayout>
  );
}

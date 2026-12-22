'use client';

import { Suspense } from 'react';
import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AssetComparePage from '@/components/assets/AssetComparePage';

export default function AssetCompareRoutePage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ASSETS">
      {/* AssetComparePage가 useSearchParams로 ?from=&to=를 읽는다. Next는 prerender 시 Suspense 경계를 요구한다. */}
      {userId && (
        <Suspense fallback={null}>
          <AssetComparePage userId={userId} />
        </Suspense>
      )}
    </MainLayout>
  );
}

'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AssetComparePage from '@/components/assets/AssetComparePage';

export default function AssetCompareRoutePage() {
  const router = useRouter();
  const { userId, isLoading: isAuthLoading, fetchSession } = useAuthStore();

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (!isAuthLoading && !userId) {
      router.push('/');
    }
  }, [isAuthLoading, userId, router]);

  if (isAuthLoading || !userId) {
    return null;
  }

  return (
    <MainLayout requiredFeature="ASSETS">
      {/* AssetComparePage가 useSearchParams로 ?from=&to=를 읽는다. Next는 prerender 시 Suspense 경계를 요구한다. */}
      <Suspense fallback={null}>
        <AssetComparePage userId={userId} />
      </Suspense>
    </MainLayout>
  );
}

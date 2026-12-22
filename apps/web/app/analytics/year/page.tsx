'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import YearReviewPage from '@/components/analytics/YearReviewPage';

export default function YearReviewRoutePage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ANALYTICS">
      {userId && <YearReviewPage userId={userId} />}
    </MainLayout>
  );
}

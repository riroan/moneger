'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AnalyticsTab from '@/components/analytics/AnalyticsTab';

export default function AnalyticsPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ANALYTICS">
      {userId && <AnalyticsTab />}
    </MainLayout>
  );
}

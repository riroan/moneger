'use client';

import { useAuthStore } from '@/stores';
import { useDashboardData } from '@/hooks/useDashboardData';
import MainLayout from '@/components/layout/MainLayout';
import RecurringTab from '@/components/recurring/RecurringTab';

export default function RecurringPage() {
  const userId = useAuthStore((state) => state.userId);
  const { refreshData } = useDashboardData({ load: false });

  return (
    <MainLayout requiredFeature="RECURRING">
      {userId && <RecurringTab userId={userId} onDataChange={refreshData} />}
    </MainLayout>
  );
}

'use client';

import { useAuthStore } from '@/stores';
import { useDashboardData } from '@/hooks/useDashboardData';
import MainLayout from '@/components/layout/MainLayout';
import SavingsTab from '@/components/savings/SavingsTab';

export default function SavingsPage() {
  const userId = useAuthStore((state) => state.userId);
  const { refreshData } = useDashboardData({ load: false });

  return (
    <MainLayout requiredFeature="SAVINGS">
      {userId && <SavingsTab userId={userId} onDataChange={refreshData} />}
    </MainLayout>
  );
}

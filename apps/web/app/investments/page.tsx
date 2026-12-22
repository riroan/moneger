'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import InvestmentsTab from '@/components/investments/InvestmentsTab';

export default function InvestmentsPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="BROKERAGE">
      {userId && <InvestmentsTab userId={userId} />}
    </MainLayout>
  );
}

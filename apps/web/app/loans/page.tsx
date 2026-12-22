'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import LoansTab from '@/components/loans/LoansTab';

export default function LoansPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ASSETS">
      {userId && <LoansTab />}
    </MainLayout>
  );
}

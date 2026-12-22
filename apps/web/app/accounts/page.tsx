'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import AccountsTab from '@/components/accounts/AccountsTab';

export default function AccountsPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="ASSETS">
      {userId && <AccountsTab />}
    </MainLayout>
  );
}

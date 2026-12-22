'use client';

import { useAuthStore } from '@/stores';
import { useDashboardData } from '@/hooks/useDashboardData';
import MainLayout from '@/components/layout/MainLayout';
import GroupsTab from '@/components/groups/GroupsTab';

export default function GroupsPage() {
  const userId = useAuthStore((state) => state.userId);
  const { refreshData } = useDashboardData({ load: false });

  return (
    <MainLayout requiredFeature="GROUPS">
      {userId && <GroupsTab userId={userId} onDataChange={refreshData} />}
    </MainLayout>
  );
}

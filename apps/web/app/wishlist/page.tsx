'use client';

import { useAuthStore } from '@/stores';
import MainLayout from '@/components/layout/MainLayout';
import WishlistTab from '@/components/wishlist/WishlistTab';

export default function WishlistPage() {
  const userId = useAuthStore((state) => state.userId);

  return (
    <MainLayout requiredFeature="WISHLIST">
      {userId && <WishlistTab />}
    </MainLayout>
  );
}

'use client';

import { RenameSheet } from '@/components/common';
import { useMutate } from '@/hooks/useMutate';
import { useAuthStore } from '@/stores/useAuthStore';

/** 닉네임 바꾸기. 가입할 때 꼭 받으면서 나중에 고칠 곳이 없었다 */
export default function NameSheet({ onClose }: { onClose: () => void }) {
  const { userName, setAuth } = useAuthStore();
  const mutate = useMutate();

  return (
    <RenameSheet
      title="닉네임 변경"
      label="닉네임"
      value={userName ?? ''}
      autoComplete="nickname"
      required="닉네임을 입력해주세요"
      onClose={onClose}
      onSave={async (name) => {
        const saved = await mutate('/api/auth/me', 'PATCH', { name }, '닉네임을 바꾸지 못했습니다');
        if (saved) setAuth({ userId: useAuthStore.getState().userId, userName: name });
        return !!saved;
      }}
    />
  );
}

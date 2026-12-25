'use client';

import { RenameSheet } from '@/components/common';
import { send, unwrap } from '@/lib/client/post-once';
import { useAuthStore } from '@/stores/useAuthStore';

/** 닉네임 바꾸기. 가입할 때 꼭 받으면서 나중에 고칠 곳이 없었다 */
export default function NameSheet({ onClose }: { onClose: () => void }) {
  const { userName, setAuth } = useAuthStore();

  return (
    <RenameSheet
      title="닉네임 변경"
      label="닉네임"
      value={userName ?? ''}
      autoComplete="nickname"
      required="닉네임을 입력해주세요"
      onClose={onClose}
      onSave={async (name) => {
        await unwrap(await send('/api/auth/me', 'PATCH', { name }));
        setAuth({ userId: useAuthStore.getState().userId, userName: name });
      }}
      failure="닉네임을 바꾸지 못했습니다"
    />
  );
}

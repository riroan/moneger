'use client';

import { useState } from 'react';
import { FieldError, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import { useMutate } from '@/hooks/useMutate';
import { useAuthStore } from '@/stores/useAuthStore';

/** 닉네임 바꾸기. 가입할 때 꼭 받으면서 나중에 고칠 곳이 없었다 */
export default function NameSheet({ onClose }: { onClose: () => void }) {
  const { userName, setAuth } = useAuthStore();
  const mutate = useMutate();
  const [name, setName] = useState(userName);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (!next) return setError('닉네임을 입력해주세요');
    if (next === userName) return onClose();
    setIsSaving(true);
    const saved = await mutate('/api/auth/me', 'PATCH', { name: next }, '닉네임을 바꾸지 못했습니다');
    setIsSaving(false);
    if (!saved) return;
    setAuth({ userId: useAuthStore.getState().userId, userName: next });
    onClose();
  };

  return (
    <Sheet
      title="닉네임 변경"
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="submit" disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <label htmlFor="settings-name" className={LABEL}>닉네임</label>
      <input
        id="settings-name"
        type="text"
        autoComplete="nickname"
        enterKeyHint="done"
        maxLength={30}
        autoFocus
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        className={error ? INPUT_ERROR : INPUT}
      />
      {error && <FieldError>{error}</FieldError>}
    </Sheet>
  );
}

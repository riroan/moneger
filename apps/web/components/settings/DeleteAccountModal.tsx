'use client';

import { INPUT, LABEL } from '@/components/common';
import { useState } from 'react';
import { useAuthStore } from '@/stores/useAuthStore';
import { unwrap } from '@/lib/client/post-once';
import { useToast } from '@/contexts/ToastContext';
import { clearDeviceData } from '@/lib/client/session';
import { tellOtherTabs } from '@/lib/client/tab-sync';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import ConfirmModal from './ConfirmModal';

export default function DeleteAccountModal({ onClose }: { onClose: () => void }) {
  const { setAuth, hasPassword } = useAuthStore();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');

  const deleteAccount = async () => {
    // 'changed'를 알리는 send를 쓰지 않는다 — 사라진 계정의 숫자를 다른 탭이 다시 받으려 한다
    await unwrap(
      await fetch('/api/auth/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        signal: withTimeLimit(SAVE_LIMIT_MS),
      })
    );
    setAuth({ userId: null, userName: '', userEmail: '' });
    tellOtherTabs('signedOut');
    clearDeviceData();
    showToast('계정을 삭제했습니다', 'success');
    // 로그인 화면으로 넘어가는 동안 '계정 삭제'가 다시 눌렸다
    onClose();
  };

  return (
    <ConfirmModal
      title="계정을 삭제할까요?"
      message={
        <>
          <p>모든 데이터가 영구적으로 삭제됩니다. 되돌릴 수 없습니다.</p>
          {hasPassword && (
            <div className="mt-5">
              <label htmlFor="delete-account-password" className={LABEL}>
                비밀번호 확인
              </label>
              <input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT}
                placeholder="비밀번호 입력"
              />
            </div>
          )}
        </>
      }
      confirmText="계정 삭제"
      isDisabled={hasPassword && !password}
      onConfirm={deleteAccount}
      failure="계정을 삭제하지 못했습니다"
      onCancel={onClose}
    />
  );
}

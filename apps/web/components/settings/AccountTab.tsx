'use client';

import { useState } from 'react';
import { FcGoogle } from 'react-icons/fc';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlan } from '@/hooks';
import { PlanBadge } from '@/components/common';
import { errorText } from '@/lib/client/error-text';
import { PASSWORD_HINT, passwordProblem } from '@/lib/password-rule';

interface AccountTabProps {
  userName: string;
  userEmail: string;
  userId: string;
  onDeleteAccountOpen: () => void;
}

export default function AccountTab({ userName, userEmail, userId, onDeleteAccountOpen }: AccountTabProps) {
  const { plan, isLoading: isLoadingPlan } = usePlan(userId);
  const { hasPassword, googleLinked, fetchSession } = useAuthStore();
  // Google 연결 결과: /api/auth/google/callback 이 /settings?google=linked|taken 으로 보낸다
  const [googleResult] = useState(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('google')
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!userId) return;

    if ((hasPassword && !currentPassword) || !newPassword || !confirmPassword) {
      setPasswordError('모든 필드를 입력해주세요');
      return;
    }

    const problem = passwordProblem(newPassword);
    if (problem) {
      setPasswordError(problem);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('새 비밀번호가 일치하지 않습니다');
      return;
    }

    setIsChangingPassword(true);

    try {
      const response = await fetch('/api/auth/password', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(errorText(data.error, '비밀번호 변경에 실패했습니다'));
      }

      setPasswordSuccess(hasPassword ? '비밀번호가 변경되었습니다' : '비밀번호를 만들었습니다');
      if (!hasPassword) fetchSession({ force: true });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setPasswordError(errorText(error, '비밀번호 변경에 실패했습니다'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div>
      <h2 className="hidden md:block text-xl font-bold text-text-primary mb-1.5">
        계정
      </h2>
      <p className="text-sm sm:text-base text-text-secondary mb-4">
        계정 정보를 확인하고 관리합니다.
      </p>

      <div className="flex flex-col gap-4">
        {/* 프로필 정보 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[14px] sm:rounded-[16px] p-4">
          <h2 className="text-base sm:text-lg font-semibold mb-4">프로필 정보</h2>
          <div className="flex flex-col gap-5">
            <div>
              <div className="text-sm text-text-muted mb-1.5">닉네임</div>
              <div className="text-base text-text-primary font-medium">{userName || '닉네임 없음'}</div>
            </div>
            <div className="border-t border-[var(--border)]" />
            <div>
              <div className="text-sm text-text-muted mb-1.5">이메일</div>
              <div className="text-base text-text-primary font-medium">{userEmail}</div>
            </div>
            <div className="border-t border-[var(--border)]" />
            <div>
              <div className="text-sm text-text-muted mb-1.5">요금제</div>
              {isLoadingPlan ? (
                <div className="text-base text-text-muted font-medium">불러오는 중...</div>
              ) : plan ? (
                <PlanBadge plan={plan} />
              ) : (
                <div className="text-base text-text-muted font-medium">-</div>
              )}
            </div>
          </div>
        </div>

        {/* 비밀번호 변경 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[14px] sm:rounded-[16px] p-4">
          <h2 className="text-base sm:text-lg font-semibold mb-4">{hasPassword ? '비밀번호 변경' : '비밀번호 만들기'}</h2>
          {!hasPassword && (
            <p className="text-xs sm:text-sm text-text-secondary -mt-2 mb-4">
              Google로 가입한 계정입니다. 비밀번호를 만들면 이메일로도 로그인할 수 있습니다 (모바일 앱 등).
            </p>
          )}
          <form onSubmit={handleChangePassword}>
            <div className="flex flex-col gap-4">
              {hasPassword && (
              <div>
                <label htmlFor="account-tab-1" className="block text-sm text-text-muted mb-2">
                  현재 비밀번호
                </label>
                <input id="account-tab-1"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPasswordError('');
                    setPasswordSuccess('');
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[10px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
                  placeholder="현재 비밀번호 입력"
                  autoComplete="current-password"
                />
              </div>
              )}
              <div>
                <label htmlFor="account-tab-2" className="block text-sm text-text-muted mb-2">
                  새 비밀번호
                </label>
                <input id="account-tab-2"
                  type="password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPasswordError('');
                    setPasswordSuccess('');
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[10px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
                  placeholder="새 비밀번호 입력"
                  autoComplete="new-password"
                  aria-describedby="account-tab-2-hint"
                />
                <p id="account-tab-2-hint" className="mt-1.5 text-xs text-text-muted">{PASSWORD_HINT}</p>
              </div>
              <div>
                <label htmlFor="account-tab-3" className="block text-sm text-text-muted mb-2">
                  새 비밀번호 확인
                </label>
                <input id="account-tab-3"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordError('');
                    setPasswordSuccess('');
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[10px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
                  placeholder="새 비밀번호 다시 입력"
                  autoComplete="new-password"
                />
              </div>
              {passwordError && (
                <p className="text-accent-coral text-sm">{passwordError}</p>
              )}
              {passwordSuccess && (
                <p className="text-accent-mint text-sm">{passwordSuccess}</p>
              )}
              <div className="mt-1">
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="w-full sm:w-auto bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[10px] font-medium text-sm sm:text-base hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3 px-6"
                >
                  {isChangingPassword ? '변경 중...' : hasPassword ? '비밀번호 변경' : '비밀번호 만들기'}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Google 계정 */}
        <div className="bg-bg-card border border-[var(--border)] rounded-[14px] sm:rounded-[16px] p-4">
          <h2 className="text-base sm:text-lg font-semibold mb-1.5">Google 계정</h2>
          {googleLinked ? (
            <p className="text-xs sm:text-sm text-text-secondary">
              연결됨 — Google로 계속하기로 로그인할 수 있습니다.
            </p>
          ) : (
            <>
              <p className="text-xs sm:text-sm text-text-secondary mb-4">
                연결하면 비밀번호 없이 Google로 로그인할 수 있습니다.
              </p>
              <a
                href="/api/auth/google?mode=link"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto bg-bg-secondary border border-[var(--border)] hover:bg-bg-card-hover text-text-primary rounded-[10px] font-medium text-sm sm:text-base transition-colors py-3 px-6"
              >
                <FcGoogle className="text-lg" />
                Google 계정 연결
              </a>
            </>
          )}
          {googleResult === 'taken' && (
            <p className="text-accent-coral text-sm mt-3">이 Google 계정은 이미 다른 계정에 연결되어 있습니다</p>
          )}
        </div>

        {/* 계정 삭제 */}
        <div className="bg-bg-card border border-accent-coral/30 rounded-[14px] sm:rounded-[16px] p-4">
          <h2 className="text-base sm:text-lg font-semibold text-accent-coral mb-1.5">계정 삭제</h2>
          <p className="text-xs sm:text-sm text-text-secondary mb-4">
            계정을 삭제하면 모든 데이터가 영구적으로 삭제됩니다. 이 작업은 되돌릴 수 없습니다.
          </p>
          <button
            onClick={onDeleteAccountOpen}
            className="w-full sm:w-auto border border-accent-coral text-accent-coral rounded-[10px] font-medium text-sm sm:text-base hover:bg-accent-coral/10 transition-colors min-h-11 cursor-pointer py-3 px-6"
          >
            계정 삭제
          </button>
        </div>
      </div>
    </div>
  );
}

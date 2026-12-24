'use client';

import { useState } from 'react';
import { FcGoogle } from 'react-icons/fc';
import { MdChevronRight } from 'react-icons/md';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlan } from '@/hooks';
import { CARD_FRAME, CardTitle, DisclosureRow, PlanBadge, PageColumns } from '@/components/common';
import { errorText } from '@/lib/client/error-text';
import { PASSWORD_HINT, passwordProblem } from '@/lib/password-rule';
import InstallGuide from './InstallGuide';
import NameSheet from './NameSheet';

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
  const [isNameOpen, setIsNameOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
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
        throw new Error(errorText(data.error, '비밀번호를 바꾸지 못했습니다'));
      }

      setPasswordSuccess(hasPassword ? '비밀번호를 바꿨습니다' : '비밀번호를 만들었습니다');
      if (!hasPassword) fetchSession({ force: true });
      setIsPasswordOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setPasswordError(errorText(error, '비밀번호를 바꾸지 못했습니다'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  const profile = [
    { label: '이메일', value: userEmail },
    { label: '요금제', value: isLoadingPlan ? '불러오는 중…' : plan ? <PlanBadge plan={plan} /> : '-' },
  ];

  return (
    <PageColumns
      summary={
        <section className={`${CARD_FRAME} px-4 sm:px-5 py-2`}>
          <h2 className="sr-only">프로필 정보</h2>
          <button
            type="button"
            onClick={() => setIsNameOpen(true)}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 border-b border-[var(--border)] py-2 text-left text-sm transition-colors hover:bg-bg-card-hover sm:text-base"
          >
            <span className="shrink-0 text-text-muted">닉네임</span>
            <span className="flex min-w-0 items-center font-medium text-text-primary">
              <span className="min-w-0 text-right [overflow-wrap:anywhere]">{userName || '닉네임 없음'}</span>
              <MdChevronRight aria-hidden className="-mr-1.5 shrink-0 text-xl text-text-muted" />
            </span>
          </button>
          <dl className="divide-y divide-[var(--border)]">
            {profile.map((row) => (
              <div key={row.label} className="flex min-h-12 items-center justify-between gap-4 py-2">
                <dt className="shrink-0 text-sm text-text-muted sm:text-base">{row.label}</dt>
                <dd className="min-w-0 text-right text-sm font-medium text-text-primary [overflow-wrap:anywhere] sm:text-base">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      }
    >
      <section className={`${CARD_FRAME} px-4 sm:px-5 py-4`}>
        <CardTitle>로그인</CardTitle>
        <ul className="flat-list">
          <DisclosureRow
            title={hasPassword ? '비밀번호 변경' : '비밀번호 만들기'}
            meta={
              passwordSuccess ? (
                <span role="status" className="font-medium text-accent-mint">{passwordSuccess}</span>
              ) : hasPassword ? undefined : (
                'Google로 가입한 계정입니다. 비밀번호를 만들면 이메일로도 로그인할 수 있습니다'
              )
            }
            expanded={isPasswordOpen}
            onToggle={() => {
              setPasswordSuccess('');
              setIsPasswordOpen(!isPasswordOpen);
            }}
          >
          <form onSubmit={handleChangePassword} className="pb-1 sm:max-w-md">
            {/* 암호 앱이 어느 계정의 비밀번호를 갱신할지 알게 한다 */}
            <input type="email" autoComplete="username" value={userEmail} readOnly hidden />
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
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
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
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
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
                  }}
                  className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-text-primary text-base focus:outline-none focus:border-accent-blue transition-colors py-2.5 px-3"
                  placeholder="새 비밀번호 다시 입력"
                  autoComplete="new-password"
                />
              </div>
              {passwordError && (
                <p role="alert" className="text-accent-coral text-sm">{passwordError}</p>
              )}
              <div className="mt-1">
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="w-full sm:w-auto bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium text-sm sm:text-base hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed py-3 px-6"
                >
                  {isChangingPassword ? '변경 중…' : hasPassword ? '비밀번호 변경' : '비밀번호 만들기'}
                </button>
              </div>
            </div>
          </form>
          </DisclosureRow>
          <li className="flat-row">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-text-primary sm:text-base">Google 계정</span>
                <span className="mt-0.5 block text-xs text-text-muted sm:text-sm">
                  {googleLinked ? 'Google로 로그인할 수 있습니다' : '연결하면 비밀번호 없이 로그인할 수 있습니다'}
                </span>
              </span>
              {googleLinked ? (
                <span className="shrink-0 text-sm font-medium text-accent-mint">연결됨</span>
              ) : (
                <a
                  href="/api/auth/google?mode=link"
                  aria-label="Google 계정 연결"
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-bg-secondary px-3.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-card-hover"
                >
                  <FcGoogle aria-hidden className="text-lg" />
                  연결
                </a>
              )}
            </div>
            {googleResult === 'taken' && (
              <p role="alert" className="mt-2 text-sm text-accent-coral">이 Google 계정은 이미 다른 계정에 연결되어 있습니다</p>
            )}
          </li>
        </ul>
      </section>

      <InstallGuide />

      <section className={`${CARD_FRAME} px-4 sm:px-5 py-2`}>
        <button
          type="button"
          onClick={onDeleteAccountOpen}
          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-accent-coral sm:text-base">계정 삭제</span>
            <span className="mt-0.5 block text-xs text-text-muted sm:text-sm">모든 데이터가 지워지고 되돌릴 수 없습니다</span>
          </span>
          <MdChevronRight aria-hidden className="-mr-1 shrink-0 text-xl text-text-muted" />
        </button>
      </section>
      {isNameOpen && <NameSheet onClose={() => setIsNameOpen(false)} />}
    </PageColumns>
  );
}

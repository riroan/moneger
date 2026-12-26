'use client';

import { useState } from 'react';
import { FcGoogle } from 'react-icons/fc';
import { MdChevronRight } from 'react-icons/md';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlan } from '@/hooks';
import { CARD_FRAME, CardTitle, DisclosureRow, FieldError, INPUT, LABEL, PageColumns, PlanBadge, PRIMARY_BTN, QUIET_BTN, StatRows } from '@/components/common';
import { errorText } from '@/lib/client/error-text';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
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
  const { plan, isLoading: isLoadingPlan, isUnknown: isPlanUnknown } = usePlan(userId);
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
  /** current·next·confirm은 그 칸 아래, form은 서버가 거절한 까닭 */
  const [passwordErrors, setPasswordErrors] = useState<Partial<Record<'current' | 'next' | 'confirm' | 'form', string>>>({});
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const clearPasswordError = (field: keyof typeof passwordErrors) => setPasswordErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordErrors({});
    setPasswordSuccess('');

    if (!userId) return;

    const errors: typeof passwordErrors = {
      current: hasPassword && !currentPassword ? '현재 비밀번호를 입력해주세요' : undefined,
      next: newPassword ? passwordProblem(newPassword) || undefined : '새 비밀번호를 입력해주세요',
      confirm: !confirmPassword ? '새 비밀번호를 한 번 더 입력해주세요' : newPassword !== confirmPassword ? '새 비밀번호가 일치하지 않습니다' : undefined,
    };
    if (Object.values(errors).some(Boolean)) {
      setPasswordErrors(errors);
      return;
    }

    setIsChangingPassword(true);

    try {
      const response = await fetch('/api/auth/password', {
        method: 'PATCH',
        signal: withTimeLimit(SAVE_LIMIT_MS),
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
      setPasswordErrors({ form: errorText(error, '비밀번호를 바꾸지 못했습니다') });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const profile = [
    { label: '이메일', value: userEmail },
    { label: '요금제', value: isLoadingPlan ? '불러오는 중…' : isPlanUnknown ? '확인하지 못했습니다' : plan ? <PlanBadge plan={plan} /> : '-' },
  ];

  return (
    <>
      <PageColumns
        summary={
          <section className={`${CARD_FRAME} px-4 lg:px-5 py-2`}>
            <h2 className="sr-only">프로필 정보</h2>
            <button
              type="button"
              onClick={() => setIsNameOpen(true)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border-b border-[var(--border)] py-2 text-left transition-colors hover:bg-bg-card-hover"
            >
              <span className="shrink-0 text-sm text-text-secondary">닉네임</span>
              <span className="flex min-w-0 items-center text-[min(1rem,5.8vw)] font-semibold text-text-primary">
                <span className="min-w-0 text-right [overflow-wrap:anywhere]">{userName || '닉네임 없음'}</span>
                <MdChevronRight aria-hidden className="-mr-1.5 shrink-0 text-xl text-text-muted" />
              </span>
            </button>
            <StatRows items={profile} />
          </section>
        }
      >
        <section className={`${CARD_FRAME} px-4 lg:px-5 py-4`}>
          <CardTitle>로그인</CardTitle>
          <ul className="flat-list">
            <DisclosureRow
              title={hasPassword ? '비밀번호 변경' : '비밀번호 만들기'}
              meta={
                passwordSuccess ? (
                  <span role="status" className="font-medium text-accent-mint">{passwordSuccess}</span>
                ) : hasPassword ? undefined : (
                  'Google로 가입한 계정입니다. 비밀번호를 만들면 이메일로도 로그인할 수 있습니다.'
                )
              }
              expanded={isPasswordOpen}
              onToggle={() => {
                setPasswordSuccess('');
                setIsPasswordOpen(!isPasswordOpen);
              }}
            >
            <form onSubmit={handleChangePassword} className="pb-1 lg:max-w-md">
              {/* 암호 앱이 어느 계정의 비밀번호를 갱신할지 알게 한다 */}
              <input type="email" autoComplete="username" value={userEmail} readOnly hidden />
              <div className="flex flex-col gap-4">
                {hasPassword && (
                <div>
                  <label htmlFor="account-tab-1" className={LABEL}>
                    현재 비밀번호
                  </label>
                  <input id="account-tab-1"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      clearPasswordError('current');
                    }}
                    aria-invalid={!!passwordErrors.current}
                    className={INPUT}
                    placeholder="현재 비밀번호 입력"
                    autoComplete="current-password"
                  />
                  {passwordErrors.current && <FieldError>{passwordErrors.current}</FieldError>}
                </div>
                )}
                <div>
                  <label htmlFor="account-tab-2" className={LABEL}>
                    새 비밀번호
                  </label>
                  <input id="account-tab-2"
                    type="password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      clearPasswordError('next');
                    }}
                    aria-invalid={!!passwordErrors.next}
                    className={INPUT}
                    placeholder="새 비밀번호 입력"
                    autoComplete="new-password"
                    aria-describedby="account-tab-2-hint"
                  />
                  {passwordErrors.next ? (
                    <FieldError id="account-tab-2-hint">{passwordErrors.next}</FieldError>
                  ) : (
                    <p id="account-tab-2-hint" className="mt-1.5 text-xs text-text-muted">{PASSWORD_HINT}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="account-tab-3" className={LABEL}>
                    새 비밀번호 확인
                  </label>
                  <input id="account-tab-3"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearPasswordError('confirm');
                    }}
                    aria-invalid={!!passwordErrors.confirm}
                    className={INPUT}
                    placeholder="새 비밀번호 다시 입력"
                    autoComplete="new-password"
                  />
                  {passwordErrors.confirm && <FieldError>{passwordErrors.confirm}</FieldError>}
                </div>
                {passwordErrors.form && (
                  <p role="alert" className="text-accent-coral text-sm">{passwordErrors.form}</p>
                )}
                <div className="mt-1">
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className={`${PRIMARY_BTN} w-full`}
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
                  <span className="block text-sm font-medium text-text-primary lg:text-base">Google 계정</span>
                  <span className="mt-0.5 block text-xs text-text-muted lg:text-sm">
                    {googleLinked ? 'Google로 로그인할 수 있습니다' : '연결하면 비밀번호 없이 로그인할 수 있습니다'}
                  </span>
                </span>
                {googleLinked ? (
                  <span className="shrink-0 text-sm font-medium text-accent-mint">연결됨</span>
                ) : (
                  <a
                    href="/api/auth/google?mode=link"
                    aria-label="Google 계정 연결"
                    className={`${QUIET_BTN.plain} shrink-0 gap-2`}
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

        <section className={`${CARD_FRAME} px-4 lg:px-5 py-2`}>
          <button
            type="button"
            onClick={onDeleteAccountOpen}
            className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-accent-coral lg:text-base">계정 삭제</span>
              <span className="mt-0.5 block text-xs text-text-muted lg:text-sm">모든 데이터가 지워지고 되돌릴 수 없습니다</span>
            </span>
            <MdChevronRight aria-hidden className="-mr-1 shrink-0 text-xl text-text-muted" />
          </button>
        </section>
      </PageColumns>
      {/* 기둥 안에 두면 기둥(sticky)이 층을 새로 만들어 넓은 화면의 머리글이 시트 위로 올라온다 */}
      {isNameOpen && <NameSheet onClose={() => setIsNameOpen(false)} />}
    </>
  );
}

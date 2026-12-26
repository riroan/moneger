'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { FcGoogle } from 'react-icons/fc';
import { useAuthStore } from '@/stores/useAuthStore';
import FieldError from '@/components/common/FieldError';
import { CARD } from '@/components/common/card';
import { INPUT, LABEL } from '@/components/common/field-class';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/common/button-class';
import { errorText } from '@/lib/client/error-text';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import { PASSWORD_HINT, passwordProblem } from '@/lib/password-rule';

// Google 로그인에서 돌아올 때 /login?error=... 로 오는 이유
const GOOGLE_ERRORS: Record<string, string> = {
  google_email_exists:
    '이 이메일로 가입된 계정이 있습니다. 비밀번호로 로그인한 뒤 설정 > 계정에서 Google 계정을 연결해주세요',
  google_failed: 'Google로 로그인하지 못했습니다. 다시 시도해주세요',
  google_state: 'Google 로그인이 만료되었습니다. 다시 시도해주세요',
};

async function postJson(url: string, body: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: withTimeLimit(SAVE_LIMIT_MS),
  });
  return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
}

interface AuthScreenProps {
  /** 가입 화면부터. '무료로 시작하기'를 누른 사람에게 로그인 칸을 보이지 않는다 */
  startWithSignup?: boolean;
}

/** 로그인(/login)과 가입(/signup). 한 화면이라 오가도 적던 이메일이 남는다 */
export default function AuthScreen({ startWithSignup = false }: AuthScreenProps) {
  const router = useRouter();
  const { fetchSession, setAuth } = useAuthStore();
  const [isAuthChecked, setIsAuthChecked] = useState(false);

  // 로그인 상태면 메인 페이지로 리다이렉트
  useEffect(() => {
    const googleError = new URLSearchParams(window.location.search).get('error');
    if (googleError) setError(GOOGLE_ERRORS[googleError] ?? GOOGLE_ERRORS.google_failed);

    fetchSession().then((ok) => {
      if (ok) {
        router.replace('/');
      } else {
        setIsAuthChecked(true);
      }
    });
  }, [fetchSession, router]);

  const [isSignup, setIsSignup] = useState(startWithSignup);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [nameError, setNameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordConfirmError, setPasswordConfirmError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreementError, setAgreementError] = useState('');

  /** 주소도 함께 바꿔, 새로 고치거나 돌아와도 보던 쪽이 열린다 */
  const switchMode = (toSignup: boolean) => {
    setIsSignup(toSignup);
    window.history.replaceState(null, '', toSignup ? '/signup' : '/login');
    document.title = `${toSignup ? '회원가입' : '로그인'} - Moneger`;
  };

  // 이메일 유효성 검사
  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setEmail(value);

    if (value && !validateEmail(value)) {
      setEmailError('올바른 이메일 형식이 아닙니다');
    } else {
      setEmailError('');
    }
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setName(value);

    if (isSignup && !value.trim()) {
      setNameError('닉네임을 입력해주세요');
    } else {
      setNameError('');
    }
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setPassword(value);

    // 규칙은 새로 정할 때만 알린다. 로그인에서 막으면 예전 규칙으로 만든 비밀번호로는 들어올 수 없다
    setPasswordError(isSignup && value ? passwordProblem(value) ?? '' : '');

    // 비밀번호 확인 필드도 재검증
    if (passwordConfirm && value !== passwordConfirm) {
      setPasswordConfirmError('비밀번호가 일치하지 않습니다');
    } else {
      setPasswordConfirmError('');
    }
  };

  const handlePasswordConfirmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setPasswordConfirm(value);

    if (value && value !== password) {
      setPasswordConfirmError('비밀번호가 일치하지 않습니다');
    } else {
      setPasswordConfirmError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setError('');

    // 유효성 검사
    let hasError = false;

    // 이메일 검증
    if (!email.trim()) {
      setEmailError('이메일을 입력해주세요');
      hasError = true;
    } else if (!validateEmail(email)) {
      setEmailError('올바른 이메일 형식이 아닙니다');
      hasError = true;
    }

    // 닉네임 검증 (회원가입만)
    if (isSignup && !name.trim()) {
      setNameError('닉네임을 입력해주세요');
      hasError = true;
    }

    // 비밀번호 검증
    if (!password) {
      setPasswordError('비밀번호를 입력해주세요');
      hasError = true;
    } else if (isSignup) {
      const problem = passwordProblem(password);
      if (problem) {
        setPasswordError(problem);
        hasError = true;
      }
    }

    // 비밀번호 확인 검증 (회원가입만)
    if (isSignup && !passwordConfirm) {
      setPasswordConfirmError('비밀번호를 한 번 더 입력해주세요');
      hasError = true;
    } else if (isSignup && password !== passwordConfirm) {
      setPasswordConfirmError('비밀번호가 일치하지 않습니다');
      hasError = true;
    }

    // 약관 동의 검증 (회원가입만)
    if (isSignup && (!agreeTerms || !agreePrivacy)) {
      setAgreementError('이용약관과 개인정보 처리방침에 모두 동의해주세요');
      hasError = true;
    } else {
      setAgreementError('');
    }

    if (hasError) {
      // 큰글씨에서는 버튼까지 내려오면 잘못된 칸이 화면 위로 지나가 있다. 오류가 그려진 뒤에 그 칸으로
      setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }

    setIsLoading(true);
    const failure = isSignup ? '가입하지 못했습니다. 잠시 뒤 다시 시도해주세요' : '로그인하지 못했습니다. 잠시 뒤 다시 시도해주세요';

    try {
      let isTaken = false;
      if (isSignup) {
        const signup = await postJson('/api/auth/signup', { email, password, name });
        // 가입은 됐는데 답만 끊긴 뒤 다시 누르면 '이미 사용 중'이 된다. 이메일이 이미 있으면 이 비밀번호로 들어가지는지 본다
        if (!signup.ok && signup.status !== 409) throw new Error(errorText(signup.data.error, failure));
        isTaken = !signup.ok;
      }

      // 가입했으면 방금 정한 비밀번호로 바로 들어간다 — 같은 것을 다시 치게 하지 않는다
      const login = await postJson('/api/auth/login', { email, password });
      if (!login.ok) {
        if (isTaken) throw new Error('이미 사용 중인 이메일입니다');
        if (!isSignup) throw new Error(errorText(login.data.error, failure));
        switchMode(false);
        setPassword('');
        setPasswordConfirm('');
        setSuccessMessage('가입했습니다. 로그인해주세요');
        return;
      }

      // 세션 쿠키는 서버가 설정, 클라이언트 상태만 갱신 후 메인 페이지로 이동
      const { user } = login.data.data;
      setAuth({ userId: user.id, userName: user.name || '', userEmail: user.email });
      router.push('/');
    } catch (err) {
      setError(errorText(err, failure));
    } finally {
      setIsLoading(false);
    }
  };

  // 세션 확인을 기다리지 않고 첫 HTML부터 폼을 보인다. 지난번에 로그인돼 있던 사람은 곧 홈으로 가므로 확인 전까지 가린다(.boot-landing)
  return (
    <>
      <div className="noise-overlay" />
      <div className="gradient-orb orb-1" />
      <div className="gradient-orb orb-2" />
      <main className={`${isAuthChecked ? '' : 'boot-landing '}relative z-10 flex min-h-dvh items-center justify-center overflow-x-hidden p-4 sm:py-8`}>
        <div className={`${CARD} w-full sm:max-w-md`}>
          {/* Logo */}
          <div className="flex items-center justify-center mb-5">
            <Image
              src="/logo.svg"
              alt="MONEGER"
              width={64}
              height={64}
              loading="eager"
              className="h-12 w-12 rounded-[12px]"
            />
          </div>

          {/* Title */}
          <div className="text-center mb-5">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary mb-1">
              MONEGER
            </h1>
            <p className="text-text-secondary text-sm">
              {isSignup ? '새로운 계정을 만드세요' : '스마트한 가계부 관리'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Email */}
            <div>
              <label htmlFor="login-page-1" className={LABEL}>
                이메일
              </label>
              <input id="login-page-1"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                value={email}
                onChange={handleEmailChange}
                placeholder="example@email.com"
                aria-invalid={!!emailError}
                className={INPUT}
              />
              {emailError && <FieldError>{emailError}</FieldError>}
            </div>

            {/* Name (회원가입 시에만) */}
            {isSignup && (
              <div>
                <label htmlFor="login-page-2" className={LABEL}>
                  닉네임
                </label>
                <input id="login-page-2"
                  type="text"
                  autoComplete="nickname"
                  value={name}
                  onChange={handleNameChange}
                  placeholder="홍길동"
                  aria-invalid={!!nameError}
                  className={INPUT}
                />
                {nameError && <FieldError>{nameError}</FieldError>}
              </div>
            )}

            {/* Password */}
            <div>
              <label htmlFor="login-page-3" className={LABEL}>
                비밀번호
              </label>
              <div className="relative">
                <input id="login-page-3"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={handlePasswordChange}
                  placeholder="비밀번호 입력"
                  aria-invalid={!!passwordError}
                  className={`${INPUT} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                  aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                >
                  {showPassword ? (
                    // 눈 뜬 아이콘
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 5C7 5 2.73 8.11 1 12.5C2.73 16.89 7 20 12 20C17 20 21.27 16.89 23 12.5C21.27 8.11 17 5 12 5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <circle cx="12" cy="12.5" r="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  ) : (
                    // 눈 감은 아이콘
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M2 12C2 12 5 19 12 19C19 19 22 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                  )}
                </button>
              </div>
              {passwordError ? (
                <FieldError>{passwordError}</FieldError>
              ) : isSignup ? (
                <p className="mt-1.5 text-xs text-text-muted">
                  {PASSWORD_HINT}
                </p>
              ) : null}
            </div>

            {/* Password Confirm (회원가입 시에만) */}
            {isSignup && (
              <div>
                <label htmlFor="login-page-4" className={LABEL}>
                  비밀번호 확인
                </label>
                <div className="relative">
                  <input id="login-page-4"
                    type={showPasswordConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={passwordConfirm}
                    onChange={handlePasswordConfirmChange}
                    placeholder="비밀번호 다시 입력"
                    aria-invalid={!!passwordConfirmError}
                    className={`${INPUT} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                    className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                    aria-label={showPasswordConfirm ? '비밀번호 숨기기' : '비밀번호 보기'}
                  >
                    {showPasswordConfirm ? (
                      // 눈 뜬 아이콘
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12 5C7 5 2.73 8.11 1 12.5C2.73 16.89 7 20 12 20C17 20 21.27 16.89 23 12.5C21.27 8.11 17 5 12 5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <circle cx="12" cy="12.5" r="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : (
                      // 눈 감은 아이콘
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M2 12C2 12 5 19 12 19C19 19 22 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      </svg>
                    )}
                  </button>
                </div>
                {passwordConfirmError && <FieldError>{passwordConfirmError}</FieldError>}
              </div>
            )}

            {/* Agreement Checkboxes (회원가입 시에만) */}
            {isSignup && (
              <div className="flex flex-col">
                <label className="flex min-h-11 items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => {
                      setAgreeTerms(e.target.checked);
                      if (e.target.checked && agreePrivacy) setAgreementError('');
                    }}
                  />
                  <span className="text-xs text-text-secondary">
                    <Link href="/terms" target="_blank" className="text-accent-mint underline underline-offset-2">
                      이용약관
                    </Link>
                    에 동의합니다 (필수)
                  </span>
                </label>
                <label className="flex min-h-11 items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreePrivacy}
                    onChange={(e) => {
                      setAgreePrivacy(e.target.checked);
                      if (agreeTerms && e.target.checked) setAgreementError('');
                    }}
                  />
                  <span className="text-xs text-text-secondary">
                    <Link href="/privacy" target="_blank" className="text-accent-mint underline underline-offset-2">
                      개인정보 처리방침
                    </Link>
                    에 동의합니다 (필수)
                  </span>
                </label>
                {agreementError && (
                  <FieldError>{agreementError}</FieldError>
                )}
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div role="status" className="rounded-[12px] border border-accent-mint bg-accent-mint/10 px-3 py-2.5 text-sm text-accent-mint animate-[fadeIn_0.3s_ease-out]">
                {successMessage}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div role="alert" className="rounded-[12px] border border-accent-coral bg-accent-coral/10 px-3 py-2.5 text-sm text-accent-coral">
                {error}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className={`${PRIMARY_BTN} mt-1 w-full`}
            >
              {isLoading ? '처리 중…' : isSignup ? '회원가입' : '로그인'}
            </button>
          </form>

          {/* Google — 없는 계정이면 바로 가입 */}
          <div className="flex items-center gap-3 my-4 text-xs text-text-muted">
            <div className="flex-1 border-t border-[var(--border)]" />
            또는
            <div className="flex-1 border-t border-[var(--border)]" />
          </div>
          <a
            href="/api/auth/google"
            className={`${SECONDARY_BTN} w-full gap-2`}
          >
            <FcGoogle className="text-lg" />
            Google로 계속하기
          </a>
          {/* 글꼴을 받기 전에도 두 줄이어야 한다 — 세 줄이었다가 줄어들며 카드가 한 번 밀렸다 */}
          <p className="mx-auto mt-2 max-w-[19rem] text-center text-xs text-text-muted">
            처음이면 가입되며,{' '}
            <Link href="/terms" target="_blank" className="underline">이용약관</Link>과{' '}
            <Link href="/privacy" target="_blank" className="underline">개인정보 처리방침</Link>에 동의하는 것으로 봅니다.
          </p>

          {/* Toggle */}
          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => {
                switchMode(!isSignup);
                setError('');
                setEmailError('');
                setNameError('');
                setPasswordError('');
                setPasswordConfirmError('');
                setPasswordConfirm('');
                setShowPassword(false);
                setShowPasswordConfirm(false);
                setAgreeTerms(false);
                setAgreePrivacy(false);
                setAgreementError('');
              }}
              className="min-h-11 text-sm text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            >
              {isSignup ? '이미 계정이 있으신가요? ' : '계정이 없으신가요? '}
              <span className="text-accent-mint font-medium">
                {isSignup ? '로그인' : '회원가입'}
              </span>
            </button>
          </div>
        </div>
      </main>
    </>
  );
}

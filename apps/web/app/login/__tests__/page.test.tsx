import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import LoginPage from '../page';
import SignupPage from '../../signup/page';
import { useAuthStore } from '@/stores/useAuthStore';

// Mock useRouter
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

// Mock fetch
const mockFetch = global.fetch as jest.Mock;

async function renderLoginForm() {
  render(<LoginPage />);
  // 마운트 시 세션 확인(fetchSession)이 비동기로 끝난 뒤에야 폼이 나타난다
  await waitFor(() => {
    expect(screen.getByPlaceholderText('example@email.com')).toBeInTheDocument();
  });
}

describe('LoginPage', () => {
  let mockPush: jest.Mock;

  beforeEach(() => {
    mockPush = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
    });
    useAuthStore.setState({ userId: null, userName: '', userEmail: '', isLoading: true });
    mockFetch.mockReset();
    // 마운트 시 호출되는 /api/auth/me의 기본 응답 — 세션 없음(로그인 폼을 보여줘야 함)
    mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: 'Unauthorized' }) });
  });

  it('로그인 폼이 렌더링되어야 함', async () => {
    await renderLoginForm();

    // 로그인 폼의 주요 요소들이 렌더링되는지 확인
    expect(screen.getByPlaceholderText('example@email.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('비밀번호 입력')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
    expect(screen.getByText('MONEGER')).toBeInTheDocument();
    expect(screen.getByText('스마트한 가계부 관리')).toBeInTheDocument();
  });

  it('이메일과 비밀번호를 입력할 수 있어야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    const emailInput = screen.getByPlaceholderText('example@email.com');
    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);
    const passwordInput = passwordInputs[0]; // 첫 번째가 비밀번호 입력 필드

    // 이메일 입력
    await user.type(emailInput, 'test@example.com');
    expect(emailInput).toHaveValue('test@example.com');

    // 비밀번호 입력
    await user.type(passwordInput, 'Password123!');
    expect(passwordInput).toHaveValue('Password123!');
  });

  it('성공적으로 로그인하면 메인 페이지로 이동해야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // Mock 성공 응답 (다음 fetch 호출 = 로그인 제출)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: {
            id: '1',
            email: 'test@example.com',
            name: '테스트 사용자',
          },
          accessToken: 'mock-token',
        },
      }),
    });

    const emailInput = screen.getByPlaceholderText('example@email.com');
    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);
    const passwordInput = passwordInputs[0];
    const loginButton = screen.getByRole('button', { name: '로그인' });

    // 폼 입력
    await user.type(emailInput, 'test@example.com');
    await user.type(passwordInput, 'Password123!');

    // 로그인 버튼 클릭
    await user.click(loginButton);

    // 메인 페이지로 이동했는지 확인
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/');
    });

    // 세션 쿠키는 서버가 설정 — 클라이언트 상태(useAuthStore)만 갱신되었는지 확인
    const state = useAuthStore.getState();
    expect(state.userId).toBe('1');
    expect(state.userName).toBe('테스트 사용자');
    expect(state.userEmail).toBe('test@example.com');
  });

  it('로그인 실패 시 에러 메시지를 표시해야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // Mock 실패 응답
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        success: false,
        error: '이메일 또는 비밀번호가 올바르지 않습니다',
      }),
    });

    const emailInput = screen.getByPlaceholderText('example@email.com');
    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);
    const passwordInput = passwordInputs[0];
    const loginButton = screen.getByRole('button', { name: '로그인' });

    // 폼 입력
    await user.type(emailInput, 'wrong@example.com');
    await user.type(passwordInput, 'Wrong123!');

    // 로그인 버튼 클릭
    await user.click(loginButton);

    // 에러 메시지가 표시되는지 확인
    await waitFor(() => {
      expect(screen.getByText('이메일 또는 비밀번호가 올바르지 않습니다')).toBeInTheDocument();
    });

    // 메인 페이지로 이동하지 않았는지 확인
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('회원가입 링크를 클릭하면 회원가입 폼으로 전환되어야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // 초기에는 로그인 폼
    expect(screen.getByText('스마트한 가계부 관리')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();

    // 회원가입 링크 클릭
    const signupLink = screen.getByText('회원가입');
    await user.click(signupLink);

    // 회원가입 폼으로 전환 확인
    await waitFor(() => {
      expect(screen.getByText('새로운 계정을 만드세요')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '회원가입' })).toBeInTheDocument();
      expect(screen.getByPlaceholderText('홍길동')).toBeInTheDocument(); // 이름 필드가 나타남
    });
  });

  it('비밀번호 표시/숨기기 토글이 작동해야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);
    const passwordInput = passwordInputs[0] as HTMLInputElement;
    // 레이블 '비밀번호'가 입력칸에 연결돼 있어 getAllByLabelText는 입력칸도 잡는다 — 버튼만 고른다
    const toggleButtons = screen.getAllByRole('button', { name: /비밀번호 (보기|숨기기)/ });
    const toggleButton = toggleButtons[0]; // 첫 번째 토글 버튼

    // 초기 상태: password type
    expect(passwordInput.type).toBe('password');

    // 토글 버튼 클릭 - 비밀번호 보기
    await user.click(toggleButton);
    expect(passwordInput.type).toBe('text');

    // 다시 토글 - 비밀번호 숨기기
    await user.click(toggleButton);
    expect(passwordInput.type).toBe('password');
  });

  it('회원가입 성공 시 로그인 화면으로 전환되어야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // 회원가입 모드로 전환
    const signupLink = screen.getByText('회원가입');
    await user.click(signupLink);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '회원가입' })).toBeInTheDocument();
    });

    // Mock 회원가입 성공 응답
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: {
            id: 'new-user-1',
            email: 'new@example.com',
            name: '새사용자',
          },
        },
      }),
    });

    // 폼 입력
    const emailInput = screen.getByPlaceholderText('example@email.com');
    const nameInput = screen.getByPlaceholderText('홍길동');
    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);

    await user.type(nameInput, '새사용자');
    await user.type(emailInput, 'new@example.com');
    await user.type(passwordInputs[0], 'Password123!');
    await user.type(passwordInputs[1], 'Password123!');

    // 약관 동의 체크
    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[0]); // 이용약관
    await user.click(checkboxes[1]); // 개인정보 처리방침

    // 회원가입 버튼 클릭
    const signupButton = screen.getByRole('button', { name: '회원가입' });
    await user.click(signupButton);

    // 로그인 화면으로 전환되고 성공 메시지 표시
    await waitFor(() => {
      expect(screen.getByText('가입했습니다. 로그인해주세요.')).toBeInTheDocument();
    });

    // 로그인 버튼이 다시 나타나야 함
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
  });

  it('회원가입 시 비밀번호가 일치하지 않으면 에러를 표시해야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // 회원가입 모드로 전환
    const signupLink = screen.getByText('회원가입');
    await user.click(signupLink);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '회원가입' })).toBeInTheDocument();
    });

    // 폼 입력 - 비밀번호 불일치
    const emailInput = screen.getByPlaceholderText('example@email.com');
    const nameInput = screen.getByPlaceholderText('홍길동');
    const passwordInputs = screen.getAllByPlaceholderText(/^비밀번호/);

    await user.type(nameInput, '새사용자');
    await user.type(emailInput, 'new@example.com');
    await user.type(passwordInputs[0], 'Password123!');
    await user.type(passwordInputs[1], 'Different123!');

    // 회원가입 버튼 클릭
    const signupButton = screen.getByRole('button', { name: '회원가입' });
    await user.click(signupButton);

    // 에러 메시지 확인
    await waitFor(() => {
      expect(screen.getByText('비밀번호가 일치하지 않습니다')).toBeInTheDocument();
    });
  });

  it('로그인 폼으로 돌아갈 수 있어야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();

    // 회원가입 모드로 전환
    await user.click(screen.getByText('회원가입'));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '회원가입' })).toBeInTheDocument();
    });

    // 로그인 링크 클릭
    await user.click(screen.getByText('로그인'));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
      expect(screen.getByText('스마트한 가계부 관리')).toBeInTheDocument();
    });
  });

  it('예전 규칙으로 만든 짧은 비밀번호로도 로그인을 시도할 수 있어야 함', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { user: { id: '1', email: 'a@b.co', name: null } } }) });

    await user.type(screen.getByPlaceholderText('example@email.com'), 'a@b.co');
    await user.type(screen.getByPlaceholderText('비밀번호 입력'), 'abc123');
    await user.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/'));
  });

  it('가입하면 다시 로그인하지 않고 바로 들어간다', async () => {
    const user = userEvent.setup({ delay: null });
    await renderLoginForm();
    await user.click(screen.getByRole('button', { name: /계정이 없으신가요/ }));
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: {} }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { user: { id: '1', email: 'a@b.co', name: '이름' } } }) });

    await user.type(screen.getByPlaceholderText('example@email.com'), 'a@b.co');
    await user.type(screen.getByPlaceholderText('홍길동'), '이름');
    const [pw, confirm] = screen.getAllByPlaceholderText(/^비밀번호/);
    await user.type(pw, 'Password-123');
    await user.type(confirm, 'Password-123');
    for (const box of screen.getAllByRole('checkbox')) await user.click(box);
    await user.click(screen.getByText('회원가입'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/'));
    const urls = mockFetch.mock.calls.map(([url]) => url);
    expect(urls.slice(-2)).toEqual(['/api/auth/signup', '/api/auth/login']);
  });

  describe('가입은 됐는데 답이 끊겨 다시 누르면', () => {
    const signupAgain = async (login: object) => {
      const user = userEvent.setup({ delay: null });
      render(<SignupPage />);
      await waitFor(() => expect(screen.getByText('새로운 계정을 만드세요')).toBeInTheDocument());
      mockFetch
        .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: '이미 사용 중인 이메일입니다' }) })
        .mockResolvedValueOnce(login);
      await user.type(screen.getByPlaceholderText('example@email.com'), 'a@b.co');
      await user.type(screen.getByPlaceholderText('홍길동'), '이름');
      const [pw, confirm] = screen.getAllByPlaceholderText(/^비밀번호/);
      await user.type(pw, 'Password-123');
      await user.type(confirm, 'Password-123');
      for (const box of screen.getAllByRole('checkbox')) await user.click(box);
      await user.click(screen.getByRole('button', { name: '회원가입' }));
    };

    it('같은 비밀번호로 들어가지면 그대로 들어간다', async () => {
      await signupAgain({ ok: true, status: 200, json: async () => ({ data: { user: { id: '1', email: 'a@b.co', name: '이름' } } }) });
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/'));
    });

    it('남의 이메일이면 이미 사용 중이라고만 한다', async () => {
      await signupAgain({ ok: false, status: 401, json: async () => ({ error: '이메일 또는 비밀번호가 올바르지 않습니다' }) });
      expect(await screen.findByText('이미 사용 중인 이메일입니다')).toBeInTheDocument();
      expect(screen.queryByText(/올바르지 않습니다/)).not.toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });

  it('빠뜨린 칸이 있으면 맨 위의 그 칸으로 옮긴다', async () => {
    const user = userEvent.setup();
    await renderLoginForm();
    await user.click(screen.getByText('회원가입'));
    await user.type(screen.getByLabelText('이메일'), 'a@b.com');
    await user.click(screen.getByRole('button', { name: '회원가입' }));
    await waitFor(() => expect(screen.getByLabelText('닉네임')).toHaveFocus());
  });
});

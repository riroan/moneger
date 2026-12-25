import { act, render } from '@testing-library/react';
import { ThemeProvider } from '@/contexts/ThemeContext';

describe('인쇄할 때의 테마', () => {
  afterEach(() => localStorage.clear());

  it('다크를 쓰는 사람도 찍는 동안만 라이트로 바꾸고, 고른 테마는 그대로 둔다', () => {
    localStorage.setItem('theme', 'dark');
    render(<ThemeProvider>화면</ThemeProvider>);
    const root = document.documentElement;

    act(() => void window.dispatchEvent(new Event('beforeprint')));
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('theme')).toBe('dark');

    act(() => void window.dispatchEvent(new Event('afterprint')));
    expect(root).toHaveAttribute('data-theme', 'dark');
  });
});

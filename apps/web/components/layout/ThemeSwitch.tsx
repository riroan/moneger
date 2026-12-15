'use client';

import { MdDarkMode, MdLightMode } from 'react-icons/md';
import { useTheme } from '@/contexts/ThemeContext';

/**
 * 다크 모드 스위치(프로필 메뉴·설정 메뉴 공용).
 *
 * 행 전체가 하나의 role="switch" 버튼이다 — 작은 트랙만 누를 수 있으면 손가락으로 맞히기 어렵고,
 * 레이블을 눌러도 바뀌어야 한다(KRDS 토글 스위치). 레이블은 상태와 무관하게 '다크 모드'로 고정하고
 * 켜짐/꺼짐은 aria-checked와 손잡이 위치로 전달한다(상태마다 레이블이 바뀌면 무엇을 켜는지 헷갈린다).
 */
export default function ThemeSwitch() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={toggleTheme}
      className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-sm text-text-primary transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue/70"
    >
      <span className="flex items-center gap-2">
        {isDark ? <MdDarkMode className="text-lg" aria-hidden /> : <MdLightMode className="text-lg" aria-hidden />}
        다크 모드
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${isDark ? 'bg-accent-purple' : 'bg-text-muted'}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            isDark ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  );
}

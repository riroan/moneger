'use client';

import { MdDarkMode, MdLightMode } from 'react-icons/md';
import { useTheme } from '@/contexts/ThemeContext';

/** 로그인 전 화면(첫 화면·약관) 머리글의 밝기 바꾸기 */
export default function ThemeButton() {
  const { toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="테마 전환"
      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[12px] text-xl text-text-secondary transition-colors hover:bg-bg-card"
    >
      {/* 테마는 첫 스크립트가 정하므로 아이콘도 CSS로 고른다 — 서버 HTML과 어긋나지 않게 */}
      <MdLightMode aria-hidden className="[[data-theme=light]_&]:hidden" />
      <MdDarkMode aria-hidden className="hidden [[data-theme=light]_&]:block" />
    </button>
  );
}

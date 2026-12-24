'use client';

import { MdDarkMode, MdLightMode } from 'react-icons/md';
import SwitchRow from '@/components/common/SwitchRow';
import { useTheme } from '@/contexts/ThemeContext';

/** 다크 모드 스위치(프로필 메뉴·설정 메뉴 공용). 레이블은 상태와 무관하게 '다크 모드'로 고정한다 */
export default function ThemeSwitch() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <SwitchRow
      checked={isDark}
      onChange={toggleTheme}
      className="px-3.5 transition-colors hover:bg-bg-card-hover"
      label={
        <span className="flex items-center gap-2">
          {isDark ? <MdDarkMode className="text-lg" aria-hidden /> : <MdLightMode className="text-lg" aria-hidden />}
          다크 모드
        </span>
      }
    />
  );
}

'use client';

import { memo } from 'react';

interface FABProps {
  onClick: () => void;
  visible?: boolean;
}

/** 데스크톱 전용. 모바일은 하단 탭 바 가운데 +(BottomNav) */
function FAB({ onClick, visible = true }: FABProps) {
  if (!visible) return null;

  return (
    <button aria-label="내역 추가"
      onClick={onClick}
      className="fab fixed bottom-8 right-8 hidden sm:flex w-20 h-20 rounded-[18px] bg-gradient-to-br from-accent-mint to-accent-blue border-none text-bg-primary text-4xl font-normal leading-none cursor-pointer shadow-[0_8px_32px_var(--glow-mint)] transition-all hover:scale-110 hover:rotate-90 hover:shadow-[0_12px_48px_var(--glow-mint)] z-[100] items-center justify-center"
    >
      +
    </button>
  );
}

export default memo(FAB);

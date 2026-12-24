import type { IconType } from 'react-icons';

/** 줄 앞의 아이콘 칸. 내역·카테고리·저축 목표·설정 줄이 모두 이것 하나 */
export default function IconTile({ icon: Icon, color, className = '' }: { icon: IconType; /** 사용자가 고른 색 */ color?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-bg-secondary text-lg text-text-secondary ${className}`}
      style={{ color: color ?? undefined }}
    >
      <Icon />
    </span>
  );
}

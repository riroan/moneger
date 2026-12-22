'use client';

import { memo } from 'react';

export interface DonutSlice {
  id: string;
  value: number;
  color: string;
}

interface DonutProps {
  slices: DonutSlice[];
  /** 지름(px) */
  size?: number;
  /** 고리 두께(px) */
  thickness?: number;
  activeIndex?: number | null;
  onActiveChange?: (index: number | null) => void;
  /** 스크린리더용 설명. 값 목록이 옆에 있으면 비워 두고 장식으로 취급한다 */
  label?: string;
}

const TAU = Math.PI * 2;

/**
 * 비율 도넛. 홈·고정비·증권의 도넛 하나 때문에 차트 라이브러리(압축 약 110KB)를 받던 것을 SVG로 바꿨다.
 * 축이 있는 그래프(선·막대)는 계속 recharts를 쓴다.
 */
function Donut({ slices, size = 160, thickness = 30, activeIndex = null, onActiveChange, label }: DonutProps) {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.value), 0);
  if (total <= 0) return null;

  const half = size / 2;
  const radius = half - thickness / 2 - 4; // 활성 조각이 두꺼워질 여유 4px
  const circumference = TAU * radius;
  const drawn = slices.map((slice, index) => ({ ...slice, index })).filter((slice) => slice.value > 0);
  const gap = drawn.length > 1 ? 2 : 0;
  // 각 조각의 시작 위치 = 앞 조각들의 합
  const starts = drawn.map((_, i) => drawn.slice(0, i).reduce((sum, slice) => sum + (slice.value / total) * circumference, 0));

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="-rotate-90"
    >
      {drawn.map((slice, i) => {
        const length = (slice.value / total) * circumference;
        const isActive = activeIndex === slice.index;
        return (
          <circle
            key={slice.id}
            cx={half}
            cy={half}
            r={radius}
            fill="none"
            stroke={slice.color}
            strokeWidth={isActive ? thickness + 6 : thickness}
            // 아주 작은 조각도 점으로는 보이게
            strokeDasharray={`${Math.max(length - gap, 1)} ${circumference}`}
            strokeDashoffset={-starts[i]}
            opacity={activeIndex === null || isActive ? 0.9 : 0.4}
            className="transition-[opacity,stroke-width] duration-200"
            onMouseEnter={onActiveChange && (() => onActiveChange(slice.index))}
            onMouseLeave={onActiveChange && (() => onActiveChange(null))}
          />
        );
      })}
    </svg>
  );
}

export default memo(Donut);

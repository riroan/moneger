'use client';

import { memo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { FaChartLine, FaGift, FaHeartbeat } from 'react-icons/fa';
import { MdSavings, MdHome, MdDirectionsCar, MdSchool, MdFlight, MdDevices } from 'react-icons/md';

interface PrimaryGoal {
  id: string;
  name: string;
  icon: string;
  currentAmount: number;
  targetAmount: number;
  targetDate: string;
  progressPercent: number;
}

interface SavingsCardProps {
  primaryGoal?: PrimaryGoal | null;
  onViewAll?: () => void;
}

const GOAL_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  home: MdHome,
  car: MdDirectionsCar,
  school: MdSchool,
  travel: MdFlight,
  device: MdDevices,
  gift: FaGift,
  health: FaHeartbeat,
  savings: MdSavings,
};

function SavingsCard({
  primaryGoal,
  onViewAll,
}: SavingsCardProps) {
  const IconComponent = primaryGoal ? (GOAL_ICON_MAP[primaryGoal.icon] || MdSavings) : null;

  return (
    <div
      className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-[fadeIn_0.2s_ease-out] p-4"
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
          <FaChartLine className="text-lg sm:text-xl text-accent-blue" /> 저축
        </h2>
        {onViewAll && (
          <button
            onClick={onViewAll}
            aria-label="저축 전체보기"
            className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
          >
            전체보기 →
          </button>
        )}
      </div>

      {/* 대표 저축 목표 */}
      {primaryGoal && IconComponent ? (
        <>
          {/* 현재 금액 — 이 카드의 주인공 */}
          <p className="text-2xl font-bold text-accent-blue tabular-nums leading-none">
            <span className="text-lg mr-0.5">₩</span>{formatNumber(primaryGoal.currentAmount)}
            <span className="text-sm font-semibold text-accent-mint ml-1.5">
              {primaryGoal.progressPercent}%
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-xs text-text-muted mt-1.5 min-w-0">
            <IconComponent className="shrink-0" />
            <span className="[overflow-wrap:anywhere]">{primaryGoal.name}</span>
            <span className="text-accent-yellow font-medium shrink-0">· 대표</span>
          </p>

          {/* 진행률 바 — 구분선 역할을 겸한다 */}
          <div className="w-full h-1.5 bg-bg-secondary rounded-full overflow-hidden mt-4">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-mint to-accent-blue transition-all duration-300"
              style={{ width: `${Math.min(primaryGoal.progressPercent, 100)}%` }}
            />
          </div>

          <div className="mt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted">목표 금액</span>
              <span className="font-medium tabular-nums">
                <span className="mr-px">₩</span>{formatNumber(primaryGoal.targetAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 mt-1.5">
              <span className="text-text-muted">목표일</span>
              <span className="tabular-nums">{primaryGoal.targetDate}</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-text-muted">대표 저축 목표를 설정해주세요</p>
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="mt-3 flex w-full min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-[var(--border)] text-sm font-medium text-text-secondary transition-colors hover:bg-bg-card-hover"
            >
              목표 정하러 가기
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default memo(SavingsCard);

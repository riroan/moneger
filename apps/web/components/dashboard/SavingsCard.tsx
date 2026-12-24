'use client';

import { memo } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CARD, CardTitle, MoreLink } from '@/components/common';
import CardStat from './CardStat';
import { FaGift, FaHeartbeat } from 'react-icons/fa';
import { MdSavings, MdHome, MdDirectionsCar, MdSchool, MdFlight, MdDevices } from 'react-icons/md';
import { filledPercent } from '@/lib/utils/percent';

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
  /** 목표 전체의 합 — 대표를 정하지 않았을 때 보여 준다 */
  goals?: { count: number; currentAmount: number; targetAmount: number };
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
  goals,
  onViewAll,
}: SavingsCardProps) {
  const hasGoals = !!primaryGoal || (goals?.count ?? 0) > 0;
  const goalsPercent = goals ? filledPercent(goals.currentAmount, goals.targetAmount) : 0;
  const IconComponent = primaryGoal ? (GOAL_ICON_MAP[primaryGoal.icon] || MdSavings) : null;

  return (
    <div
      className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}
    >
      <CardTitle
        className={hasGoals ? undefined : 'mb-1'}
        action={onViewAll && <MoreLink label={hasGoals ? '저축 전체 보기' : '저축 목표 정하기'} onClick={onViewAll}>{hasGoals ? '전체 보기' : '정하기'}</MoreLink>}
      >
        저축
      </CardTitle>

      {/* 대표 저축 목표 */}
      {primaryGoal && IconComponent ? (
        <CardStat
          value={formatCurrency(primaryGoal.currentAmount)}
          unit={`${primaryGoal.progressPercent}%`}
          sub={
            <>
              <IconComponent className="mr-1.5 inline align-[-0.125em]" aria-hidden />
              {primaryGoal.name}
            </>
          }
          progress={primaryGoal.progressPercent}
          rows={[
            { label: '목표 금액', value: formatCurrency(primaryGoal.targetAmount) },
            { label: '목표일', value: primaryGoal.targetDate.replace(/ 목표$/, '') },
          ]}
        />
      ) : goals && goals.count > 0 ? (
        <CardStat
          value={formatCurrency(goals.currentAmount)}
          unit={`${goalsPercent}%`}
          sub={`목표 ${goals.count}개`}
          progress={goalsPercent}
          rows={[{ label: '목표 금액', value: formatCurrency(goals.targetAmount) }]}
        />
      ) : (
        <p className="text-sm text-text-muted">저축 목표를 정하면 얼마나 모았는지 보여줍니다</p>
      )}
    </div>
  );
}

export default memo(SavingsCard);

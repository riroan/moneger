'use client';

import { memo } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CARD, CardTitle, MoreLink } from '@/components/common';
import CardStat from './CardStat';
import { FaGift, FaHeartbeat } from 'react-icons/fa';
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
      className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}
    >
      <CardTitle
        className={primaryGoal ? undefined : 'mb-1'}
        action={onViewAll && <MoreLink label={primaryGoal ? '저축 전체보기' : '저축 목표 정하기'} onClick={onViewAll}>{primaryGoal ? '전체보기' : '정하기'}</MoreLink>}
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
            { label: '목표일', value: primaryGoal.targetDate },
          ]}
        />
      ) : (
        <p className="text-sm text-text-muted">대표 저축 목표를 정하면 얼마나 모았는지 보여줍니다</p>
      )}
    </div>
  );
}

export default memo(SavingsCard);

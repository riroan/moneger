'use client';

import { startTransition, useOptimistic } from 'react';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import { fullMonthLabel, moveMonth } from '@/lib/utils/month-key';
import Stepper from './Stepper';

/** 달 넘기기('YYYY-MM'). 달 이름을 먼저 바꾸고 내용은 뒤이어 그린다 */
export default function MonthStepper({ month, onChange }: { month: string; onChange: (next: (month: string) => string) => void }) {
  const [shown, setShown] = useOptimistic(month);
  const move = (delta: number) =>
    startTransition(() => {
      setShown((value) => moveMonth(value, delta));
      onChange((value) => moveMonth(value, delta));
    });

  return <Stepper label={fullMonthLabel(shown)} unit="달" onPrevious={() => move(-1)} onNext={() => move(1)} isLast={shown >= currentMonthKey()} />;
}

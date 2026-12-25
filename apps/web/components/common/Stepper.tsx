import { MdChevronLeft, MdChevronRight } from 'react-icons/md';

const STEP_BTN =
  'inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-2xl text-text-secondary transition-colors hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30';

interface StepperProps {
  /** 가운데 글자: '2026년 12월', '2026년' */
  label: string;
  /** 넘기는 단위: '달', '해' */
  unit: string;
  onPrevious: () => void;
  onNext: () => void;
  isFirst?: boolean;
  isLast?: boolean;
}

/** 앞뒤로 넘기기(달·해). 좁은 화면에서는 남는 폭을 다 쓰고, 글자를 키워 모자라면 `PageBar`의 다음 줄로 내려간다 */
export default function Stepper({ label, unit, onPrevious, onNext, isFirst = false, isLast = false }: StepperProps) {
  return (
    <div className="flex flex-1 select-none items-center justify-between rounded-[12px] border border-[var(--border)] bg-bg-card lg:flex-none">
      <button type="button" className={STEP_BTN} aria-label={`이전 ${unit}`} disabled={isFirst} onClick={onPrevious}>
        <MdChevronLeft aria-hidden />
      </button>
      <span className="whitespace-nowrap text-center text-sm font-semibold tabular-nums text-text-primary min-[360px]:text-base lg:min-w-[96px]">{label}</span>
      <button type="button" className={STEP_BTN} aria-label={`다음 ${unit}`} disabled={isLast} onClick={onNext}>
        <MdChevronRight aria-hidden />
      </button>
    </div>
  );
}

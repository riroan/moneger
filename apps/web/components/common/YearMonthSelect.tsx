import SelectBox from './SelectBox';

interface YearMonthSelectProps {
  /** '시작 날짜'처럼 — 칸마다 '시작 날짜 연도'로 읽힌다 */
  label: string;
  years: readonly number[];
  months: readonly number[];
  year: number;
  month: number;
  onYear: (year: number) => void;
  onMonth: (month: number) => void;
}

/** 연·월 고르기. 라벨과 두 칸을 한 묶음으로 */
export default function YearMonthSelect({ label, years, months, year, month, onYear, onMonth }: YearMonthSelectProps) {
  // 고를 수 있는 범위보다 앞선 해(이미 지난 목표)도 '년'을 붙여 보이게 목록에 넣는다
  const yearList = years.includes(year) ? years : [year, ...years].sort((a, b) => a - b);
  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-medium text-text-secondary">{label}</legend>
      <div className="flex gap-2">
        <SelectBox ariaLabel={`${label} 연도`} options={yearList.map((y) => ({ value: y, label: `${y}년` }))} value={year} onChange={onYear} />
        <SelectBox ariaLabel={`${label} 월`} options={months.map((m) => ({ value: m, label: `${m}월` }))} value={month} onChange={onMonth} />
      </div>
    </fieldset>
  );
}

'use client';

/**
 * recharts를 쓰는 그림은 모두 이 파일에 둔다.
 * 화면마다 따로 import하면 번들러가 recharts(압축 110KB)를 화면 수만큼 복제해, 자산 → 분석으로 옮길 때마다 새로 받았다.
 * 화면에서는 여기 말고 '@/components/charts'(지연 로딩)를 import한다.
 */
import type { ReactElement } from 'react';
import { useAppStore } from '@/stores/useAppStore';
import { categoryLines } from '@/lib/utils/line-style';
import { axisTicks, evenLabels, rangeTicks } from '@/lib/utils/axis-ticks';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import type { AnalyticsResult } from '@/lib/services/analytics.service';
import { othersLabel } from './others-label';

// DESIGN.md accent tokens — CSS 변수라 라이트 모드 재정의를 함께 받는다
const COLOR_MINT = 'var(--accent-mint)';
const COLOR_CORAL = 'var(--accent-coral)';
const COLOR_BLUE = 'var(--accent-blue)';
const COLOR_PURPLE = 'var(--accent-purple)';
const COLOR_YELLOW = 'var(--accent-yellow)';

// 화면 어디서나 같은 뜻: 저축은 blue, 투자는 purple, 지출은 coral. 현금은 들어온 돈이라 mint
const COLORS = {
  cash: COLOR_MINT,
  investment: COLOR_PURPLE,
  savings: COLOR_BLUE,
  other: 'var(--text-muted)',
  expense: COLOR_CORAL,
  trend: COLOR_BLUE,
};

const tooltipStyle = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

/** 기본값(1.5초)은 숫자를 보러 온 사람을 기다리게 한다. recharts는 동작 줄이기 설정을 보지 않아 직접 끈다 */
const DRAW = {
  animationDuration: 400,
  isAnimationActive: typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
} as const;

function money(value: number): string {
  return formatCurrency(Math.round(value));
}

/** 축 눈금: 1,600만 / 1.2억. 만 단위로만 쓰면 '12000만'처럼 길어져 축 폭을 넘고 앞자리가 잘린다 */
function axisMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  // 눈금은 어림하지 않는다 — 12,500과 10,000이 둘 다 '1만'이 됐다
  const short = (unit: number) => Number((abs / unit).toFixed(2)).toLocaleString('ko-KR');
  if (abs >= 100000000) return `${sign}${short(100000000)}억`;
  if (abs >= 10000) return `${sign}${short(10000)}만`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
}

/** 모든 그래프가 쓰는 세로축. 눈금은 axisTicks(0부터)나 rangeTicks(언저리만)로 고른다 */
function moneyAxis(ticks: number[]) {
  return {
    ticks,
    // 값이 모두 0이면 눈금은 0 하나다. 0을 맨 아래에 둔다
    domain: [ticks[0], ticks.length > 1 ? ticks[ticks.length - 1] : 1],
    interval: 0 as const,
    tickFormatter: axisMoney,
    tick: { fill: 'var(--text-muted)', fontSize: 12 },
    axisLine: false,
    tickLine: false,
    width: 56,
  };
}

/** 0부터 그리는 그래프의 눈금: 그리는 값을 모두 담는다 */
function ticksFor(values: (number | null | undefined)[], count?: number) {
  const numbers = values.map((value) => Number(value) || 0);
  return axisTicks(Math.min(0, ...numbers), Math.max(0, ...numbers), count);
}

/** 좁은 화면에서는 이름을 같은 간격으로 솎는다. 넓으면 차트에 맡긴다(첫 달에 연도가 붙어 폭이 제각각) */
function monthAxis(data: { label: string }[], isMobile: boolean) {
  return isMobile ? { ticks: evenLabels(data, 6), interval: 0 as const } : { minTickGap: 1 };
}

function formatXAxisLabel(label: string, isMobile: boolean, index: number) {
  const month = label.replace(/^\d{4}년 /, '');
  // 넓은 화면은 첫 달과 해가 바뀌는 1월에만 연도를 붙인다. 좁은 화면은 달만 — 연도는 눌렀을 때 나오는 말풍선에
  return !isMobile && (index === 0 || month === '1월') ? label : month;
}

/** 말풍선의 줄 순서를 범례와 같게 — recharts 기본은 가나다순이다 */
function inOrder(names: string[]) {
  return (item: { name?: unknown }) => names.indexOf(String(item.name));
}

function dayLabel(date: string): string {
  const [, , day] = date.split('-');
  return `${Number(day)}일`;
}

function linearRegression(points: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const sumX = points.reduce((sum, p) => sum + p.x, 0);
  const sumY = points.reduce((sum, p) => sum + p.y, 0);
  const sumXY = points.reduce((sum, p) => sum + p.x * p.y, 0);
  const sumXX = points.reduce((sum, p) => sum + p.x * p.x, 0);
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

/** 모든 그래프의 틀. 화면 읽기에는 축 눈금('0 100만 200만')만 들려 무엇이 얼마인지 알 수 없었다 → 값을 말로 붙인다 */
function ChartBox({ label, children }: { label: string; children: ReactElement }) {
  return (
    <div className="h-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

/** '11월 수입 ₩0, 지출 ₩0. 12월 …'. 아직 오지 않은 달은 건너뛴다 */
function seriesText<K extends string>(title: string, data: ({ label: string } & Record<K, number | null>)[], keys: K[]): string {
  const months = data
    .filter((row) => keys.some((key) => row[key] !== null))
    .map((row) => `${row.label} ${keys.map((key) => `${key} ${money(row[key] ?? 0)}`).join(', ')}`);
  return [title, ...months].join('. ');
}

function trendText(trends: AnalyticsResult['categoryTrends']): string {
  const first = trends.data[0];
  const last = trends.data[trends.data.length - 1];
  const lines = trends.categories.map((cat) => `${cat.name} ${money(Number(first?.[cat.id]) || 0)}에서 ${money(Number(last?.[cat.id]) || 0)}`);
  return [`카테고리별 지출 추이 그래프. ${first?.label}부터 ${last?.label}까지`, ...lines].join('. ');
}

export function MonthlyFlowChart({
  data,
  monthlyTarget,
  isMobile,
}: {
  data: { label: string; 수입: number; 지출: number; 저축: number; '남은 돈': number }[];
  monthlyTarget: number | null;
  isMobile: boolean;
}) {
  // maxBarSize만 두면 넓은 화면에서 막대가 제 칸 가운데로 흩어져 한 달로 묶여 보이지 않는다. 자리가 모자라면 recharts가 줄인다
  const barSize = isMobile ? undefined : 20;
  const ticks = ticksFor([...data.flatMap((row) => [row.수입, row.지출, row.저축, row['남은 돈']]), monthlyTarget]);
  return (
    <ChartBox label={seriesText('월별 수입·지출·저축 그래프', data, ['수입', '지출', '저축', '남은 돈'])}>
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tickFormatter={(label, index) => formatXAxisLabel(label, isMobile, index)} {...monthAxis(data, isMobile)} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
        <YAxis {...moneyAxis(ticks)} />
        <Tooltip
          formatter={(value, name) => [formatCurrency(Number(value) || 0), String(name)]}
          itemSorter={inOrder(['수입', '지출', '저축', '남은 돈'])}
          contentStyle={tooltipStyle}
        />
        <ReferenceLine y={0} stroke="var(--border)" />
        {monthlyTarget != null && (
          <ReferenceLine y={monthlyTarget} stroke={COLOR_YELLOW} strokeDasharray="4 3" strokeWidth={1.5} />
        )}
        <Bar {...DRAW} dataKey="수입"   fill={COLOR_MINT}   radius={[4,4,0,0]} barSize={barSize} />
        <Bar {...DRAW} dataKey="지출"   fill={COLOR_CORAL}  radius={[4,4,0,0]} barSize={barSize} />
        <Bar {...DRAW} dataKey="저축"   fill={COLOR_BLUE}   radius={[4,4,0,0]} barSize={barSize} />
        <Line {...DRAW} type="monotone" dataKey="남은 돈" stroke={COLOR_PURPLE} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: COLOR_PURPLE, strokeWidth: 0 }} />
      </ComposedChart>
    </ChartBox>
  );
}

export function WeekdayChart({ data }: { data: AnalyticsResult['dowPattern'] }) {
  const peak = Math.max(...data.map((entry) => entry.amount));
  return (
    <ChartBox label={`요일별 지출 그래프. ${data.map((entry) => `${entry.day} ${money(entry.amount)}`).join(', ')}`}>
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
        <YAxis {...moneyAxis(ticksFor(data.map((entry) => entry.amount), 4))} />
        <Tooltip
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter={((v: any, n: string) => [formatCurrency(Number(v) || 0), n]) as any}
          contentStyle={tooltipStyle}
          itemStyle={{ color: 'var(--text-primary)' }}
        />
        <Bar {...DRAW} dataKey="amount" name="지출" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {data.map((entry) => (
            <Cell
              key={entry.day}
              // 가장 많이 쓴 요일만 또렷하게. 주말을 coral로 칠하면 '지출 경고'로 읽혔다
              fill={COLOR_BLUE}
              fillOpacity={entry.amount === peak ? 1 : 0.35}
            />
          ))}
        </Bar>
      </ComposedChart>
    </ChartBox>
  );
}

export function CategoryTrendsChart({ trends, isMobile }: { trends: AnalyticsResult['categoryTrends']; isMobile: boolean }) {
  const lines = categoryLines(trends.categories);
  const ticks = ticksFor(trends.data.flatMap((row) => [...trends.categories.map((cat) => Number(row[cat.id])), Number(row.others)]), 4);
  return (
    <ChartBox label={trendText(trends)}>
      <ComposedChart data={trends.data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tickFormatter={(label, index) => formatXAxisLabel(label, isMobile, index)} {...monthAxis(trends.data as { label: string }[], isMobile)} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} padding={isMobile ? { left: 10, right: 10 } : { left: 24, right: 24 }} />
        <YAxis {...moneyAxis(ticks)} />
        <Tooltip
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter={((v: any, n: string) => [formatCurrency(Number(v) || 0), n]) as any}
          // 많이 쓴 것부터
          itemSorter={(item) => -Number(item.value ?? 0)}
          contentStyle={tooltipStyle}
        />
        {trends.categories.map((cat, i) => (
          <Line {...DRAW}
            key={cat.id}
            type="monotone"
            dataKey={cat.id}
            name={cat.name}
            stroke={lines[i].color}
            strokeWidth={2}
            strokeDasharray={{ line: undefined, dashed: '6 4', dotted: '2 3' }[lines[i].type]}
            dot={{ r: 3, fill: lines[i].color, strokeDasharray: 'none' }}
            activeDot={{ r: 4 }}
          />
        ))}
        {trends.data.some((d) => 'others' in d) && (
          <Line {...DRAW} type="monotone" dataKey="others" name={othersLabel(trends)} stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="4 3" dot={{ r: 2, fill: 'var(--text-muted)', strokeDasharray: 'none' }} />
        )}
      </ComposedChart>
    </ChartBox>
  );
}

/** 월 저축 막대 하나. 지금까지 모은 돈은 화면 위 숫자에 있어, 단위가 다른 세로축을 하나 더 세우지 않는다 */
export function SavingsFlowChart({ data }: { data: { label: string; amount: number }[] }) {
  return (
    <ChartBox label={`월별 저축 그래프. ${data.map((row) => `${row.label} ${money(row.amount)}`).join(', ')}`}>
      <BarChart data={data} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis {...moneyAxis(ticksFor(data.map((row) => row.amount), 4))} />
        <Tooltip
          cursor={{ fill: 'var(--bg-card-hover)' }}
          contentStyle={tooltipStyle}
          labelStyle={{ color: 'var(--text-secondary)', marginBottom: '4px' }}
          itemStyle={{ color: 'var(--text-primary)' }}
          formatter={(value: number | undefined) => [formatCurrency(value ?? 0), '저축']}
        />
        <Bar {...DRAW} dataKey="amount" fill={COLOR_BLUE} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ChartBox>
  );
}

export function YearFlowChart({ data }: { data: { label: string; 수입: number | null; 지출: number | null; 저축: number | null }[] }) {
  const isMobile = useAppStore((state) => state.isMobile);
  return (
    <ChartBox label={seriesText('월별 수입·지출·저축 그래프', data, ['수입', '지출', '저축'])}>
      {/* 12개월 × 3계열을 막대로 그리면 모바일에서 막대가 실선처럼 가늘어진다 → 곡선 3개로 흐름을 본다 */}
      <LineChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          ticks={evenLabels(data, isMobile ? 6 : 12)}
          interval={0}
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis {...moneyAxis(ticksFor(data.flatMap((row) => [row.수입, row.지출, row.저축])))} />
        <Tooltip
          cursor={{ stroke: 'var(--border)' }}
          contentStyle={tooltipStyle}
          formatter={(value, name) => [formatCurrency(Number(value ?? 0)), String(name)]}
          itemSorter={inOrder(['수입', '지출', '저축'])}
        />
        {/* 아직 오지 않은 달은 null이라 선이 거기서 끊긴다(connectNulls 기본 false) — 0으로 떨어지지 않게 */}
        {[
          ['수입', COLOR_MINT],
          ['지출', COLOR_CORAL],
          ['저축', COLOR_BLUE],
        ].map(([key, color]) => (
          <Line {...DRAW}
            key={key}
            type="monotone"
            dataKey={key}
            stroke={color}
            strokeWidth={2}
            dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 4, stroke: color, strokeWidth: 2, fill: 'var(--bg-card)' }}
          />
        ))}
      </LineChart>
    </ChartBox>
  );
}

export function AssetDeltaChart({ data }: { data: { label: string; delta: number }[] }) {
  return (
    <ChartBox label={`월별 자산 증감 그래프. ${data.map((row) => `${row.label} ${formatSignedCurrency(row.delta)}`).join(', ')}`}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          interval="equidistantPreserveStart"
        />
        <YAxis {...moneyAxis(ticksFor(data.map((row) => row.delta)))} />
        <Tooltip
          cursor={{ fill: 'var(--bg-card-hover)' }}
          contentStyle={tooltipStyle}
          // Bar에 fill이 없고 Cell로만 색을 주면 항목 색이 비어 Recharts 기본 #000이 된다 → 다크 모드에서 묻힘
          itemStyle={{ color: 'var(--text-primary)' }}
          formatter={(value) => [formatSignedCurrency(Number(value ?? 0)), '증감']}
        />
        <ReferenceLine y={0} stroke="var(--border)" />
        <Bar {...DRAW} dataKey="delta" radius={[4, 4, 0, 0]} maxBarSize={36}>
          {data.map((row) => (
            <Cell key={row.label} fill={row.delta >= 0 ? COLOR_MINT : COLOR_CORAL} />
          ))}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

export interface AssetTrendSnapshot {
  month: string;
  cashKrw: number;
  investmentKrw: number;
  savingsKrw: number;
  otherKrw: number;
  totalAssetKrw: number;
}

const ASSET_PARTS = [
  ['현금', COLORS.cash, 0.55],
  ['투자', COLORS.investment, 0.55],
  ['저축', COLORS.savings, 0.55],
  ['기타', COLORS.other, 0.45],
] as const;

export function AssetTrendChart({ snapshots }: { snapshots: AssetTrendSnapshot[] }) {
  const isMobile = useAppStore((state) => state.isMobile);
  const chartData = snapshots.map((snapshot) => ({
    label: `${Number(snapshot.month.split('-')[1])}월`,
    현금: snapshot.cashKrw,
    투자: snapshot.investmentKrw,
    저축: snapshot.savingsKrw,
    기타: snapshot.otherKrw,
    총자산: snapshot.totalAssetKrw,
  }));

  // 0 위로 쌓이는 합과 아래로 쌓이는 합
  const parts = snapshots.map((s) => [s.cashKrw, s.investmentKrw, s.savingsKrw, s.otherKrw]);
  const stack = (sign: 1 | -1) => parts.map((values) => values.reduce((sum, v) => (v * sign > 0 ? sum + v : sum), 0));
  const ticks = axisTicks(Math.min(...stack(-1)), Math.max(...stack(1)));

  const first = snapshots[0];
  const last = snapshots[snapshots.length - 1];
  const ariaLabel =
    first && last ? `총자산 추이 그래프. ${chartData[0].label} ${money(first.totalAssetKrw)}에서 ${chartData[chartData.length - 1].label} ${money(last.totalAssetKrw)}` : '총자산 추이 그래프';

  return (
    <ChartBox label={ariaLabel}>
        {/* sign: 마이너스 현금은 0 아래에, 나머지는 0 위에 쌓는다 — 그냥 쌓으면 위 칸들이 0 아래로 끌려와 겹친다 */}
        <ComposedChart stackOffset="sign" data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" ticks={evenLabels(chartData, isMobile ? 6 : 12)} interval={0} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={8} />
          <YAxis {...moneyAxis(ticks)} />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, name) => [money(Number(value ?? 0)), String(name)]}
            itemSorter={inOrder(['총자산', ...ASSET_PARTS.map(([name]) => name)])}
          />
          {/* 한 번도 없던 자산은 범례에서처럼 그림과 말풍선에서도 뺀다 */}
          {ASSET_PARTS.filter(([name]) => chartData.some((point) => point[name] !== 0)).map(([name, color, fillOpacity]) => (
            <Area key={name} {...DRAW} type="monotone" dataKey={name} stackId="asset" stroke={color} fill={color} fillOpacity={fillOpacity} />
          ))}
          <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
          <Line {...DRAW} type="monotone" dataKey="총자산" stroke="var(--text-primary)" strokeWidth={2} dot={false} />
        </ComposedChart>
    </ChartBox>
  );
}

interface DailyExpensePoint {
  day: number;
  cumulativeAmount: number;
  budgetPaceKrw: number | null;
}

export function ExpenseCumulativeChart({ data, hasBudget }: { data: DailyExpensePoint[]; hasBudget: boolean }) {
  const isMobile = useAppStore((state) => state.isMobile);
  const trend = linearRegression(data.map((point) => ({ x: point.day, y: point.cumulativeAmount })));
  const chartData = data.map((point) => ({
    label: `${point.day}일`,
    spent: point.cumulativeAmount,
    pace: point.budgetPaceKrw,
    trend: trend ? Math.max(0, trend.slope * point.day + trend.intercept) : undefined,
  }));
  const ticks = ticksFor(chartData.flatMap((point) => [point.spent, point.pace, point.trend]));
  const firstPoint = data[0];
  const lastPoint = data[data.length - 1];
  const ariaLabel =
    firstPoint && lastPoint
      ? `일별 누적 지출 그래프. ${firstPoint.day}일 ${money(firstPoint.cumulativeAmount)}에서 ${lastPoint.day}일 ${money(lastPoint.cumulativeAmount)}`
      : '일별 누적 지출 그래프';

  return (
    <ChartBox label={ariaLabel}>
      <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="expenseCumulativeGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={COLORS.expense} stopOpacity={0.34} />
            <stop offset="100%" stopColor={COLORS.expense} stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          ticks={evenLabels(chartData, isMobile ? 6 : 11)}
          interval={0}
        />
        <YAxis {...moneyAxis(ticks)} />
        <Tooltip
          contentStyle={tooltipStyle}
	            formatter={(value, name) => [
	              money(Number(value ?? 0)),
	              name === 'pace' ? '예산대로라면' : name === 'trend' ? '추세' : '쓴 돈',
	            ]}
          itemSorter={inOrder(['spent', 'pace', 'trend'])}
        />
        <Area {...DRAW}
          type="monotone"
          dataKey="spent"
          name="spent"
          stroke={COLORS.expense}
          strokeWidth={2.5}
          fill="url(#expenseCumulativeGradient)"
          dot={data.length === 1 ? { r: 4, fill: COLORS.expense, strokeWidth: 0 } : false}
          activeDot={{ r: 5, stroke: COLORS.expense, strokeWidth: 2, fill: 'var(--bg-card)' }}
        />
        {hasBudget && (
          <Line {...DRAW}
            type="linear"
            dataKey="pace"
            name="pace"
            stroke="var(--accent-yellow)"
            strokeWidth={1.8}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 4, stroke: 'var(--accent-yellow)', strokeWidth: 2, fill: 'var(--bg-card)' }}
          />
        )}
        {trend && (
          <Line {...DRAW}
            type="linear"
            dataKey="trend"
            name="trend"
            stroke={COLORS.trend}
            strokeWidth={1.8}
            strokeDasharray="2 3"
            dot={false}
            activeDot={{ r: 4, stroke: COLORS.trend, strokeWidth: 2, fill: 'var(--bg-card)' }}
          />
        )}
      </ComposedChart>
    </ChartBox>
  );
}

export function InvestmentBalanceChart({ data }: { data: { date: string; totalEquityKrw: number }[] }) {
  const isMobile = useAppStore((state) => state.isMobile);
  const chartData = data.map((point) => ({
    date: point.date,
    label: dayLabel(point.date),
    value: point.totalEquityKrw,
  }));
  const ticks = rangeTicks(Math.min(...data.map((point) => point.totalEquityKrw)), Math.max(...data.map((point) => point.totalEquityKrw)));
  const firstPoint = data[0];
  const lastPoint = data[data.length - 1];
  const ariaLabel =
    firstPoint && lastPoint
      ? `투자 잔고 변화 그래프. ${firstPoint.date} ${money(firstPoint.totalEquityKrw)}에서 ${lastPoint.date} ${money(lastPoint.totalEquityKrw)}`
      : '투자 잔고 변화 그래프';

  return (
    <ChartBox label={ariaLabel}>
      <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="investmentBalanceGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={COLORS.investment} stopOpacity={0.38} />
            <stop offset="100%" stopColor={COLORS.investment} stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          ticks={evenLabels(chartData, isMobile ? 6 : 11)}
          interval={0}
        />
        <YAxis {...moneyAxis(ticks)} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value) => [money(Number(value ?? 0)), '투자 잔고']}
        />
        <Area {...DRAW}
          type="monotone"
          dataKey="value"
          name="투자 잔고"
          stroke={COLORS.investment}
          strokeWidth={2.5}
          fill="url(#investmentBalanceGradient)"
          dot={data.length === 1 ? { r: 4, fill: COLORS.investment, strokeWidth: 0 } : false}
          activeDot={{ r: 5, stroke: COLORS.investment, strokeWidth: 2, fill: 'var(--bg-card)' }}
        />
      </AreaChart>
    </ChartBox>
  );
}

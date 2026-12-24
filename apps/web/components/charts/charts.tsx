'use client';

/**
 * recharts를 쓰는 그림은 모두 이 파일에 둔다.
 * 화면마다 따로 import하면 번들러가 recharts(압축 110KB)를 화면 수만큼 복제해, 자산 → 분석으로 옮길 때마다 새로 받았다.
 * 화면에서는 여기 말고 '@/components/charts'(지연 로딩)를 import한다.
 */
import { useAppStore } from '@/stores/useAppStore';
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

// 카테고리 fallback 색상 팔레트
const CATEGORY_FALLBACK_COLORS = ['#60a5fa', '#f472b6', '#fb923c', '#a78bfa', '#34d399', '#facc15'];

const tooltipStyle = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  color: 'var(--text-primary)',
  fontSize: '12px',
};

/** 기본값(1.5초)은 숫자를 보러 온 사람을 기다리게 한다. 동작 줄이기 설정이면 recharts가 스스로 끈다 */
const DRAW = { animationDuration: 400 } as const;

function money(value: number): string {
  return formatCurrency(Math.round(value));
}

/** 축 눈금: 1,600만 / 1.2억. 만 단위로만 쓰면 '12000만'처럼 길어져 축 폭을 넘고 앞자리가 잘린다 */
function axisMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000000) return `${sign}${Number((abs / 100000000).toFixed(abs >= 10000000000 ? 0 : 1)).toLocaleString('ko-KR')}억`;
  if (abs >= 10000) return `${sign}${Math.round(abs / 10000).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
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

/**
 * 구성비 표시용. 비율은 양수 항목 합계 기준으로 다시 계산한다 — 현금(가계부 잔액)이 마이너스면
 * 스냅샷 비율(총자산 기준)이 '현금 -142%, 기타 135%'처럼 100%를 넘어 막대도 읽을 수 없었다.
 * 마이너스 항목은 비율 0 + negative 표시(막대에서 빠지고 범례에 '제외'). 음수가 없으면 결과는 이전과 같다.
 */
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
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tickFormatter={(label, index) => formatXAxisLabel(label, isMobile, index)} {...monthAxis(data, isMobile)} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
        <YAxis interval={0} tickFormatter={axisMoney} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={64} />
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
    </ResponsiveContainer>
  );
}

export function WeekdayChart({ data }: { data: AnalyticsResult['dowPattern'] }) {
  const peak = Math.max(...data.map((entry) => entry.amount));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
        <YAxis interval={0} tickFormatter={axisMoney} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={64} />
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
    </ResponsiveContainer>
  );
}

export function CategoryTrendsChart({ trends, isMobile }: { trends: AnalyticsResult['categoryTrends']; isMobile: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={trends.data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tickFormatter={(label, index) => formatXAxisLabel(label, isMobile, index)} {...monthAxis(trends.data as { label: string }[], isMobile)} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} padding={isMobile ? { left: 10, right: 10 } : { left: 24, right: 24 }} />
        <YAxis interval={0} tickFormatter={axisMoney} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={64} />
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
            stroke={cat.color ?? CATEGORY_FALLBACK_COLORS[i % CATEGORY_FALLBACK_COLORS.length]}
            strokeWidth={2}
            dot={{ r: 3, fill: cat.color ?? CATEGORY_FALLBACK_COLORS[i % CATEGORY_FALLBACK_COLORS.length] }}
            activeDot={{ r: 4 }}
          />
        ))}
        {trends.data.some((d) => 'others' in d) && (
          <Line {...DRAW} type="monotone" dataKey="others" name={othersLabel(trends)} stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="4 3" dot={{ r: 2 }} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** 월 저축 막대 하나. 지금까지 모은 돈은 화면 위 숫자에 있어, 단위가 다른 세로축을 하나 더 세우지 않는다 */
export function SavingsFlowChart({ data }: { data: { label: string; amount: number; cumulative: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          interval={0}
          width={48}
          tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={axisMoney}
        />
        <Tooltip
          cursor={{ fill: 'var(--bg-card-hover)' }}
          contentStyle={tooltipStyle}
          labelStyle={{ color: 'var(--text-secondary)', marginBottom: '4px' }}
          itemStyle={{ color: 'var(--text-primary)' }}
          formatter={(value: number | undefined, _name, item) => [
            `${formatCurrency(value ?? 0)} (누적 ${formatCurrency(item.payload.cumulative)})`,
            '저축',
          ]}
        />
        <Bar {...DRAW} dataKey="amount" fill={COLOR_BLUE} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function YearFlowChart({ data }: { data: { label: string }[] }) {
  const isMobile = useAppStore((state) => state.isMobile);
  return (
    <ResponsiveContainer width="100%" height="100%">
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
        <YAxis
          interval={0}
          tickFormatter={axisMoney}
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={60}
        />
        <Tooltip
          cursor={{ stroke: 'var(--border)' }}
          contentStyle={tooltipStyle}
          formatter={(value, name) => [formatCurrency(Number(value ?? 0)), String(name)]}
          itemSorter={inOrder(['수입', '지출', '저축'])}
          labelFormatter={(label) => `${parseInt(String(label), 10)}월`}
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
    </ResponsiveContainer>
  );
}

export function AssetDeltaChart({ data }: { data: { label: string; delta: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          interval="equidistantPreserveStart"
        />
        <YAxis
          interval={0}
          tickFormatter={axisMoney}
          tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={56}
        />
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
    </ResponsiveContainer>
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
    <div className="h-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        {/* sign: 마이너스 현금은 0 아래에, 나머지는 0 위에 쌓는다 — 그냥 쌓으면 위 칸들이 0 아래로 끌려와 겹친다 */}
        <ComposedChart stackOffset="sign" data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" ticks={evenLabels(chartData, isMobile ? 6 : 12)} interval={0} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={8} />
          <YAxis ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} interval={0} tickFormatter={axisMoney} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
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
      </ResponsiveContainer>
    </div>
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
  const ticks = axisTicks(0, Math.max(...chartData.flatMap((point) => [point.spent, point.pace ?? 0, point.trend ?? 0])));
  const firstPoint = data[0];
  const lastPoint = data[data.length - 1];
  const ariaLabel =
    firstPoint && lastPoint
      ? `일별 누적 지출 그래프. ${firstPoint.day}일 ${money(firstPoint.cumulativeAmount)}에서 ${lastPoint.day}일 ${money(lastPoint.cumulativeAmount)}`
      : '일별 누적 지출 그래프';

  return (
    <div className="h-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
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
          <YAxis
            interval={0}
            tickFormatter={axisMoney}
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={56}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]]}
          />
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
      </ResponsiveContainer>
    </div>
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
    <div className="h-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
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
          <YAxis
            interval={0}
            tickFormatter={axisMoney}
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={56}
            ticks={ticks}
            domain={[ticks[0], ticks[ticks.length - 1]]}
          />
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
      </ResponsiveContainer>
    </div>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useApi } from '@/lib/client/api';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { CARD, CardTitle, MoreLink } from '@/components/common';
import { brokersBehind } from '@/lib/utils/broker-name';
import { monthChangeLabel } from '@/lib/utils/month-key';
import { pnlClass } from '@/lib/utils/pnl';
import CardPending from './CardPending';
import CardStat from './CardStat';
import { DOT } from '@/lib/utils/dot';

interface Props {
  userId: string;
}

interface Overview {
  totalEquityKrw: string;
  unrealizedPnlKrw: string | null;
  unrealizedPnlRate: string | null;
  dayChangeKrw: string | null;
  dayChangeRate: string | null;
  monthlyReport?: Array<{
    month: string;
    changeKrw: string | null;
    changeRate: string | null;
  }>;
  connections: Array<{
    id: string;
    broker: string;
    status: string;
    accounts?: Array<{ asOf: string | null }>;
  }>;
}

function changeRateText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${n > 0 ? '+' : ''}${(n * 100).toFixed(1)}%`;
}

function latestAsOf(connections: Overview['connections']): string | null {
  let latest = 0;
  for (const connection of connections) {
    for (const account of connection.accounts ?? []) {
      if (!account.asOf) continue;
      latest = Math.max(latest, new Date(account.asOf).getTime());
    }
  }
  return latest ? new Date(latest).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'short', day: 'numeric' }) : null;
}

export default function InvestmentsSummaryCard({ userId }: Props) {
  const router = useRouter();
  const { data, isLoading, error, refetch } = useApi<Overview>(userId ? '/api/brokerage/overview' : null);

  // 로딩 전에는 렌더 안 함(레이아웃 흔들림 방지)
  if (isLoading) return null;
  if (!data) return <CardPending title="증권" error={error} onRetry={refetch} />;

  const hasConnections = (data?.connections.length ?? 0) > 0;
  const hasError = data?.connections.some((c) => c.status === 'ERROR') ?? false;

  const open = () => router.push('/investments');

  if (!hasConnections) {
    return (
      <div className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
        <CardTitle className="mb-1" action={<MoreLink label="증권사 연결" onClick={open}>연결</MoreLink>}>증권</CardTitle>
        <p className="text-sm text-text-muted">토스증권·한국투자증권 잔고를 자동으로 가져옵니다</p>
      </div>
    );
  }

  const unrealizedPnl = data?.unrealizedPnlKrw == null ? null : Number(data.unrealizedPnlKrw);
  const unrealizedPnlRate = changeRateText(data?.unrealizedPnlRate);
  const latestReport = data?.monthlyReport?.at(-1);
  const monthChange = latestReport?.changeKrw == null ? null : Number(latestReport.changeKrw);
  const monthChangeRate = changeRateText(latestReport?.changeRate);
  const latestSync = latestAsOf(data?.connections ?? []);

  return (
    <div className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
      <CardTitle action={<MoreLink label="증권 전체 보기" onClick={open} />}>
        증권
        {hasError && <span className="ml-2 whitespace-nowrap text-xs font-medium text-accent-coral">확인 필요</span>}
      </CardTitle>

      <CardStat
        value={formatCurrency(Number(data?.totalEquityKrw ?? 0))}
        sub={unrealizedPnl == null ? '평가손익은 동기화한 뒤 보여줍니다' : [formatSignedCurrency(unrealizedPnl), unrealizedPnlRate].filter(Boolean).join(DOT)}
        subTone={unrealizedPnl == null ? undefined : pnlClass(unrealizedPnl)}
        rows={[
          ...(monthChange == null
            ? []
            : [{ label: monthChangeLabel(latestReport?.month ?? ''), value: [formatSignedCurrency(monthChange), monthChangeRate].filter(Boolean).join(DOT), tone: pnlClass(monthChange) }]),
          { label: `증권사 ${data?.connections.length ?? 0}곳`, value: latestSync ? `${latestSync} 기준` : '동기화 전', tone: 'text-text-muted' },
          // 묵은 잔고가 섞인 합계를 오늘 값으로 읽지 않게
          ...brokersBehind(data?.connections ?? []).filter((c) => c.day).map((c) => ({ label: c.name, value: `${c.day} 값`, tone: 'text-text-muted' })),
        ]}
      />
    </div>
  );
}

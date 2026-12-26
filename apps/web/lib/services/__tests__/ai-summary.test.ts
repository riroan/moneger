import {
  buildAiFacts,
  buildMessages,
  sanitize,
  templateSummary,
} from '../ai-summary';
import { formatSignedCurrency } from '@moneger/shared';
import { aiSections } from '@/lib/utils/ai-sections';
import type { MonthlyAssetReport } from '../monthly-asset.service';

function makeReport(overrides: Partial<MonthlyAssetReport['current']> = {}): MonthlyAssetReport {
  const current = {
    month: '2026-06',
    totalAssetKrw: 12000000,
    cashKrw: 3000000,
    investmentKrw: 5000000,
    savingsKrw: 3500000,
    otherKrw: 500000,
    liabilityKrw: 0,
    cashRatio: 25,
    investmentRatio: 41.7,
    savingsRatio: 29.2,
    otherRatio: 4.1,
    monthlyIncomeKrw: 4000000,
    monthlyExpenseKrw: 1800000,
    monthlySavingsKrw: 1200000,
    investmentPnlKrw: 250000,
    investmentChangeKrw: 300000,
    linkedGoals: {},
    sourceStatus: 'computed',
    stored: false,
  };

  return {
    months: ['2026-05', '2026-06'],
    snapshots: [
      {
        month: '2026-05',
        totalAssetKrw: 11000000,
        cashKrw: 3500000,
        investmentKrw: 4000000,
        savingsKrw: 3000000,
        otherKrw: 500000,
        liabilityKrw: 0,
        cashRatio: 31.8,
        investmentRatio: 36.4,
        savingsRatio: 27.3,
        otherRatio: 4.5,
        monthlyIncomeKrw: 3900000,
        monthlyExpenseKrw: 1900000,
        monthlySavingsKrw: 1000000,
        investmentPnlKrw: 100000,
        investmentChangeKrw: null,
        linkedGoals: {},
        sourceStatus: 'computed',
        stored: true,
      },
      current,
    ],
    current: {
      ...current,
      previousTotalAssetKrw: 11000000,
      totalMomDelta: 1000000,
      totalMomPercent: 9.1,
      ...overrides,
    },
    report: {
      expenseBudgetKrw: 2200000,
      expenseBudgetSpentKrw: 1800000,
      isCategoryBudget: false,
      upcomingFixedKrw: 0,
      fixedKrw: { paid: 0, upcoming: 0 },
      expenseBudgetUsedPercent: 82,
      expenseMomPercent: -5,
      previousFlow: { incomeKrw: 3900000, expenseKrw: 1900000, savingsKrw: 1000000 },
      flowSoFar: { incomeKrw: 4000000, expenseKrw: 1800000, savingsKrw: 1200000 },
      lateEntryKrw: 0,
      isLateThisMonth: false,
      recordedFromDay: 1,
      savingsRate: 30,
      emergencyMonths: 5.2,
      dailyExpenses: [],
      recentExpenses: [],
      expenseCategories: [],
      topExpenseCategories: [],
      primarySavingsGoal: null,
      savingsGoals: [],
      investment: {
        totalKrw: 5000000,
        gainKrw: 300000,
        connectedKrw: 0,
        connectedGoalKrw: 0,
        unrealizedPnlKrw: 250000,
        snapshotDate: null,
        snapshotDateCount: 0,
        accounts: [],
        dailyBalances: [],
        topPosition: null,
        positions: [],
      },
    },
  };
}

describe('ai-summary service', () => {
  it('builds narrow Korean facts and messages from a monthly asset report', () => {
    const facts = buildAiFacts(makeReport(), new Date('2026-06-15T00:00:00Z'));
    const messages = buildMessages(facts);

    expect(facts.monthLabel).toBe('2026년 6월');
    expect(facts.totalAssetText).toBe('₩12,000,000');
    expect(facts.allocationText).toContain('투자 42%');
    expect(facts.allocationChangeText).toContain('현금 -7%p');
    expect(facts.monthlyFlowText).toContain('수입 ₩4,000,000');
    expect(facts.netCashFlowText).toContain(`저축 전 ${formatSignedCurrency(2200000)}`);
    expect(facts.expenseBudgetText).toContain('82%를 썼고');
    expect(facts.savingsRateChangeText).toContain('+4%p');
    expect(facts.changeDriversText).toContain(`기타 변동 ${formatSignedCurrency(-1500000)}`);
    expect(facts.insightCandidates[0]).toMatch(/\[(핵심|중요)\]/);
    expect(facts.insightCandidates.join(' ')).toContain('총자산을 가장 크게 바꾼 것은');
    expect(messages[0].content).toContain('새로운 숫자를 만들지 마라');
    expect(messages[0].content).toContain('모든 계산은 애플리케이션에서 완료된 값');
    expect(messages[0].content).toContain('비율이나 증감률을 새로 계산하지 말고');
    expect(messages[1].content).toContain('월간 흐름');
    expect(messages[1].content).toContain('총자산 변화 기여');
    expect(messages[1].content).toContain('해석 후보');
    expect(messages[1].content).toContain('1. 한 줄 요약');
    expect(messages[1].content).toContain('6. 다음 달에 볼 것');
    expect(messages[1].content).not.toContain('삼성전자');
    expect(messages[1].content).not.toContain('여행 목표');
  });

  it('handles nullable facts without inventing values', () => {
    const report = makeReport({
      previousTotalAssetKrw: null,
      totalMomDelta: null,
      totalMomPercent: null,
    });
    report.report.savingsRate = null;
    report.report.emergencyMonths = null;
    report.report.investment.gainKrw = null;

    const messages = buildMessages(buildAiFacts(report));

    expect(messages[1].content).toContain('앞 달과 비교: 데이터 없음');
    expect(messages[1].content).toContain('저축률: 데이터 없음');
    expect(messages[1].content).toContain('비상금 여력: 데이터 없음');
  });

  it('연결한 증권 계좌에 들어 있던 돈을 투자로 번 돈이라고 하지 않는다', () => {
    const report = makeReport();
    Object.assign(report.report.investment, { gainKrw: 20000, connectedKrw: 280000 });
    const facts = buildAiFacts(report);
    expect(facts.investmentChangeText).toBe(formatSignedCurrency(20000));
    expect(facts.changeDriversText).toContain(`증권 계좌 연결 ${formatSignedCurrency(280000)}`);
    expect(JSON.stringify(facts)).not.toContain(formatSignedCurrency(300000));
  });

  it('넣은 돈보다 꺼낸 돈이 많은 달에는 저축률을 말하지 않는다', () => {
    const report = makeReport();
    report.report.savingsRate = -12;
    const facts = buildAiFacts(report);
    expect(templateSummary(facts)).not.toContain('저축률');
    expect(buildMessages(facts)[1].content).not.toMatch(/저축률[^\n]*-/);
  });

  it('진행 중인 달은 앞 달의 같은 날까지와 견줬다고 말하고, 미리 적어 둔 돈은 견주지 않는다', () => {
    const report = makeReport();
    // 이 달 전체로는 저축률 60%지만 오늘까지는 30%
    report.report.flowSoFar = { incomeKrw: 1000000, expenseKrw: 0, savingsKrw: 300000 };
    report.report.previousFlow = { incomeKrw: 1000000, expenseKrw: 0, savingsKrw: 100000 };
    expect(templateSummary(buildAiFacts(report, new Date('2026-06-10T03:00:00Z')))).toContain('5월 이맘때보다 +20%p');
    // 끝난 달은 한 달 전체끼리
    expect(templateSummary(buildAiFacts(report, new Date('2026-07-10T03:00:00Z')))).toContain('5월보다 +20%p');
  });

  it('creates a deterministic structured template report', () => {
    const summary = templateSummary(buildAiFacts(makeReport()));

    expect(summary).toContain('2026년 6월 총자산은 ₩12,000,000');
    expect(summary).toContain('1. 한 줄 요약');
    expect(summary).toContain('6. 다음 달에 볼 것');
    expect(sanitize(summary).ok).toBe(true);
    // 화면이 제목과 본문으로 나눠 그릴 수 있어야 한다
    expect(aiSections(summary)).toHaveLength(6);
    // 화면과 같은 말
    expect(summary).not.toMatch(/소비|전월|현금흐름/);
  });

  it('rejects unsafe or low-quality model output', () => {
    expect(sanitize('좋습니다.').ok).toBe(true);
    expect(sanitize('').ok).toBe(false);
    expect(sanitize('지금은 매수하세요.').ok).toBe(false);
    expect(sanitize('**강조된 문장입니다.**').ok).toBe(false);
    expect(sanitize('This portfolio has good alpha beta signal trend budget savings investment cash balance report.').ok).toBe(false);
    expect(sanitize('문장입니다. 또 문장입니다. 세 번째 문장입니다.').ok).toBe(true);
    expect(sanitize('긴 문장입니다. '.repeat(400))).toEqual(
      expect.objectContaining({ ok: true })
    );
  });
});

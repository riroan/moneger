import { TransactionType } from '@prisma/client';

// Category Types
export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  color: string | null;
  icon: string | null;
  defaultBudget: number | null;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  /** 최근 90일에 직접 적은 횟수. 목록을 불러올 때만 있다 */
  recentCount?: number;
}

export interface CategoryWithSelect {
  id: string;
  name: string;
  type: TransactionType;
  color: string | null;
  icon: string | null;
}

// Transaction Types
export interface Transaction {
  id: string;
  amount: number;
  type: TransactionType;
  description: string | null;
  date: Date;
  categoryId: string | null;
  category: CategoryWithSelect | null;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface TransactionWithCategory {
  id: string;
  amount: number;
  type: TransactionType;
  description: string | null;
  date: string;
  categoryId: string | null;
  category: CategoryWithSelect | null;
  savingsGoalId?: string | null;
  groupId?: string | null;
  /** 내역을 찾을 때만 온다 */
  group?: { name: string } | null;
  recurringExpenseId?: string | null;
}

// Budget Types
export interface Budget {
  id: string;
  amount: number;
  categoryId: string | null;
  month: Date;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface BudgetWithCategory extends Budget {
  category: CategoryWithSelect | null;
}

// Summary Types
export interface CategorySummary {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  total: number;
  count: number;
  budget?: number;
  budgetUsagePercent?: number;
  prevTotal?: number;
  changePercent?: number;
}

export interface TransactionSummary {
  summary: {
    totalIncome: number;
    totalExpense: number;
    totalSavings: number;
    netAmount: number;
    balance: number;
    carryOverBalance: number;
    balanceAdjustment?: number;
  };
  budget?: {
    amount: number;
    /** 예산과 견줄 쓴 돈. 카테고리에만 예산을 정했으면 그 카테고리 것만이라 총 지출보다 적다 */
    used: number;
    remaining: number;
    usagePercent: number;
    /** 이번 달에 아직 나갈 고정비 */
    upcomingFixed: number;
  };
  categories: CategorySummary[];
  /** 카테고리를 지난달 1일부터 며칠까지와 견줬는지. 한 달 전체끼리면 null */
  compareDay?: number | null;
  /** 지난달을 온전히 적었나. 아니면 견주지 않는다 */
  isPrevRecorded?: boolean;
  transactionCount: {
    income: number;
    expense: number;
  };
  savings: {
    totalAmount: number;
    targetAmount: number;
    count: number;
    /** 목표 전체의 합 */
    goals?: { count: number; currentAmount: number; targetAmount: number };
    primaryGoal?: {
      id: string;
      name: string;
      icon: string;
      currentAmount: number;
      targetAmount: number;
      targetDate: string;
      progressPercent: number;
    } | null;
  };
}

export interface TodaySummary {
  date: string;
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  expense: {
    total: number;
    count: number;
  };
  income: {
    total: number;
    count: number;
  };
  savings: {
    total: number;
    count: number;
  };
}

// Daily Balance Types
export interface DailyBalance {
  id: string;
  userId: string;
  date: Date;
  balance: number;
  income: number;
  expense: number;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Filter Types
export interface DateRange {
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
}

export interface AmountRange {
  minAmount: number | null;
  maxAmount: number | null;
}

// Category Chart Data
export interface CategoryChartData {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  amount: number;
  count: number;
  budget?: number;
  budgetUsagePercent?: number;
  prevTotal?: number;
  changePercent?: number;
}

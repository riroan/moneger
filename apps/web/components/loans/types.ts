export interface LoanExtension {
  id: string;
  previousMaturityDate: string;
  newMaturityDate: string;
  previousRate: number;
  newRate: number;
  createdAt: string;
}

export interface Loan {
  id: string;
  name: string;
  balance: number;
  interestRate: number;
  startDate: string;
  maturityDate: string;
  extensionCount: number;
  note: string | null;
  extensions: LoanExtension[];
}

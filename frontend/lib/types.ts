export type UserRole = 'ADMIN' | 'DSA';

export type DsaCategory =
  | 'Individual'
  | 'Proprietorship'
  | 'Partnership'
  | 'LLP'
  | 'Company';

export type DsaStatus = 'Draft' | 'Pending' | 'Active' | 'Rejected';

export type LoanType = 'Personal Loan' | 'MSME Loan' | 'Gold Loan';
export type LeadStatus = 'New' | 'In Review' | 'Approved' | 'Disbursed' | 'Rejected';

export interface LeadStats {
  total: number;
  personalLoan: number;
  msmeLoan: number;
  goldLoan: number;
}

export interface DsaLead {
  id: string;
  leadRef: string;
  dsaId: string;
  dsaCode: string;
  dsaEmail: string;
  dsaName: string;
  loanType: LoanType;
  loanAmount: number;
  customerName: string;
  customerMobile: string;
  city: string;
  notes?: string;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DsaMember {
  id: string;
  referenceNo: string;
  dsaCode?: string;
  status: DsaStatus;
  fullName: string;
  category: DsaCategory;
  email: string;
  phone: string;
  pan: string;
  businessName: string;
  city: string;
  address: string;
  bankName: string;
  bankAccountNumber: string;
  ifsc: string;
  kycFileName?: string;
  kycDocId?: string;
  chequeFileName?: string;
  chequeDocId?: string;
  panEntityType?: string;
  panVerifiedByAdmin?: boolean;
  aadhaarMasked?: string;
  aadhaarVerified?: boolean;
  aadhaarName?: string;
  remarks?: string;
  leadStats?: LeadStats;
  createdAt: string;
  updatedAt: string;
}

const PAN_ENTITY_MAP: Record<string, string> = {
  P: 'Individual / Proprietorship',
  C: 'Company',
  F: 'Partnership / LLP',
  H: 'Hindu Undivided Family (HUF)',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
};

export function validatePanForCategory(
  panInput: string,
  category: DsaCategory
): { valid: boolean; entityType?: string; warning?: string } {
  const pan = panInput.trim().toUpperCase();
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
    return { valid: false };
  }
  const code = pan[3];
  const entityType = PAN_ENTITY_MAP[code] || 'Unknown Entity';

  let warning: string | undefined;
  if ((category === 'Individual' || category === 'Proprietorship') && code !== 'P') {
    warning = `4th letter "${code}" indicates ${entityType}, not Individual/Proprietorship ("P").`;
  } else if ((category === 'Partnership' || category === 'LLP') && code !== 'F') {
    warning = `4th letter "${code}" indicates ${entityType}, not Partnership/LLP ("F").`;
  } else if (category === 'Company' && code !== 'C') {
    warning = `4th letter "${code}" indicates ${entityType}, not Company ("C").`;
  }

  return { valid: true, entityType, warning };
}

export function maskPan(pan: string): string {
  if (!pan || pan.length < 6) return pan || '—';
  return `${pan.slice(0, 2)}XXXXX${pan.slice(-3)}`;
}

export function maskAccountNumber(acc: string): string {
  if (!acc || acc.length < 4) return acc || '—';
  return `${'•'.repeat(Math.max(4, acc.length - 4))}${acc.slice(-4)}`;
}

export function statusBadgeClass(status: DsaStatus): string {
  switch (status) {
    case 'Draft':
      return 'badge-draft';
    case 'Pending':
      return 'badge-clarification';
    case 'Active':
      return 'badge-active';
    case 'Rejected':
      return 'badge-rejected';
  }
}

export function leadStatusBadgeClass(status: LeadStatus): string {
  switch (status) {
    case 'New':
      return 'badge-submitted';
    case 'In Review':
      return 'badge-clarification';
    case 'Approved':
      return 'badge-approved';
    case 'Disbursed':
      return 'badge-active';
    case 'Rejected':
      return 'badge-rejected';
  }
}

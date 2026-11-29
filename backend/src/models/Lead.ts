import mongoose, { Document, Schema } from 'mongoose';

export type LoanType = 'Personal Loan' | 'MSME Loan' | 'Gold Loan';
export type LeadStatus = 'New' | 'In Review' | 'Approved' | 'Disbursed' | 'Rejected';

export interface ILead extends Document {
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
  createdAt: Date;
  updatedAt: Date;
}

const LeadSchema = new Schema<ILead>(
  {
    leadRef: { type: String, required: true, unique: true },
    dsaId: { type: String, required: true, index: true },
    dsaCode: { type: String, required: true },
    dsaEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    dsaName: { type: String, required: true, trim: true },
    loanType: {
      type: String,
      enum: ['Personal Loan', 'MSME Loan', 'Gold Loan'],
      required: true,
    },
    loanAmount: { type: Number, required: true, min: 1 },
    customerName: { type: String, required: true, trim: true },
    customerMobile: { type: String, required: true, trim: true },
    city: { type: String, default: '', trim: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['New', 'In Review', 'Approved', 'Disbursed', 'Rejected'],
      default: 'New',
    },
  },
  { timestamps: true }
);

export const LeadModel = mongoose.model<ILead>('Lead', LeadSchema);

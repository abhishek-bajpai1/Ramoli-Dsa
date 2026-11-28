import mongoose, { Document, Schema } from 'mongoose';

export type DsaCategory = 'Individual' | 'Proprietorship' | 'Partnership' | 'LLP' | 'Company';
export type DsaStatus = 'Draft' | 'Pending' | 'Active' | 'Rejected';

export interface IDsa extends Document {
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
  createdAt: Date;
  updatedAt: Date;
}

const DsaSchema = new Schema<IDsa>(
  {
    referenceNo: { type: String, required: true, unique: true },
    dsaCode: { type: String, unique: true, sparse: true },
    status: {
      type: String,
      enum: ['Draft', 'Pending', 'Active', 'Rejected'],
      default: 'Pending',
    },
    fullName: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Individual', 'Proprietorship', 'Partnership', 'LLP', 'Company'],
      default: 'Individual',
    },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    pan: { type: String, default: '', uppercase: true },
    businessName: { type: String, required: true, trim: true },
    city: { type: String, default: '' },
    address: { type: String, required: true },
    bankName: { type: String, default: '' },
    bankAccountNumber: { type: String, required: true },
    ifsc: { type: String, default: '', uppercase: true },
    kycFileName: { type: String },
    kycDocId: { type: String },
    chequeFileName: { type: String },
    chequeDocId: { type: String },
    panEntityType: { type: String },
    panVerifiedByAdmin: { type: Boolean, default: false },
    aadhaarMasked: { type: String },
    aadhaarVerified: { type: Boolean, default: false },
    aadhaarName: { type: String },
    remarks: { type: String },
  },
  { timestamps: true }
);

export const DsaModel = mongoose.model<IDsa>('Dsa', DsaSchema);

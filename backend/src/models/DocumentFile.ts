import mongoose, { Document, Schema } from 'mongoose';

export interface IDocumentFile extends Document {
  fileName: string;
  mimeType: string;
  sizeKb: number;
  docType: 'PAN' | 'CHEQUE' | 'OTHER';
  uploadedByEmail?: string;
  data: Buffer;
  createdAt: Date;
}

const DocumentFileSchema = new Schema<IDocumentFile>(
  {
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    sizeKb: { type: Number, required: true },
    docType: { type: String, enum: ['PAN', 'CHEQUE', 'OTHER'], default: 'OTHER' },
    uploadedByEmail: { type: String, lowercase: true, trim: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

export const DocumentFileModel = mongoose.model<IDocumentFile>('DocumentFile', DocumentFileSchema);

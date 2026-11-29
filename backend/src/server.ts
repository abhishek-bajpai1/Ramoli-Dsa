import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { UserModel, IUser } from './models/User';
import { DsaModel, IDsa } from './models/Dsa';
import { getNextSequence } from './models/Counter';
import { DocumentFileModel } from './models/DocumentFile';
import { LeadModel, ILead, LoanType, LeadStatus } from './models/Lead';
import { verifyFirebaseIdToken, VerifiedFirebaseUser } from './lib/verifyFirebaseToken';
import { createPersistentRateLimiter, hasValidMagicBytes } from './lib/security';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3.5 * 1024 * 1024 }, // 3.5 MB (safe under Vercel 4.5 MB limit)
});

function getXmlAttr(xml: string, tag: string, attr: string): string {
  const tagMatch = xml.match(new RegExp(`<${tag}\\b[^>]*>`, 'i'));
  if (!tagMatch) return '';
  const attrMatch = tagMatch[0].match(new RegExp(`\\b${attr}="([^"]*)"`, 'i'));
  return attrMatch ? attrMatch[1].trim() : '';
}

const app = express();
app.disable('x-powered-by');
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'ramoli_dsa_local_dev_secret';
const MONGODB_URI = process.env.MONGODB_URI || '';
const RECAPTCHA_SECRET_KEY = process.env.RECAPTCHA_SECRET_KEY || '';

const captchaRateLimit = createPersistentRateLimiter({
  bucket: 'verify-captcha',
  maxRequests: 30,
  windowMs: 60 * 1000,
});
const authSyncRateLimit = createPersistentRateLimiter({
  bucket: 'firebase-sync',
  maxRequests: 30,
  windowMs: 60 * 1000,
});
const dsaRegisterRateLimit = createPersistentRateLimiter({
  bucket: 'dsas-create',
  maxRequests: 15,
  windowMs: 60 * 1000,
});
const uploadRateLimit = createPersistentRateLimiter({
  bucket: 'documents-upload',
  maxRequests: 15,
  windowMs: 60 * 1000,
});
const leadCreateRateLimit = createPersistentRateLimiter({
  bucket: 'leads-create',
  maxRequests: 30,
  windowMs: 60 * 1000,
});

// OWASP HTTP Security Headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

async function verifyRecaptchaToken(token: string): Promise<boolean> {
  if (!RECAPTCHA_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const params = new URLSearchParams();
    params.append('secret', RECAPTCHA_SECRET_KEY);
    params.append('response', token);
    const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const data = (await res.json()) as { success?: boolean; score?: number };
    if (!data.success) return false;
    if (typeof data.score === 'number' && data.score < 0.5) return false;
    return true;
  } catch (err) {
    console.error('reCAPTCHA verify error:', err);
    return false;
  }
}

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());

let dbConnectPromise: Promise<typeof mongoose> | null = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    dbConnectPromise = null;
  }
  if (!MONGODB_URI) {
    throw new Error('Missing MONGODB_URI environment variable');
  }
  if (!dbConnectPromise) {
    dbConnectPromise = mongoose
      .connect(MONGODB_URI, { serverSelectionTimeoutMS: 8000 })
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  return dbConnectPromise;
}

app.use(async (_req, res, next) => {
  try {
    await connectDb();
    next();
  } catch (err) {
    console.error('MongoDB connection failed:', err instanceof Error ? err.message : err);
    res.status(503).json({
      ok: false,
      error: 'Database connection unavailable',
    });
  }
});

// ==================== CRYPTOGRAPHIC FIREBASE AUTH ====================
async function verifyBearerToken(req: express.Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return await verifyFirebaseIdToken(token);
  } catch {
    return null;
  }
}

async function resolveAuthUser(
  req: express.Request
): Promise<{ firebaseUser: VerifiedFirebaseUser; dbUser: IUser | null } | null> {
  const firebaseUser = await verifyBearerToken(req);
  if (!firebaseUser) return null;
  const dbUser = await UserModel.findOne({
    $or: [{ firebaseUid: firebaseUser.uid }, { email: firebaseUser.email }],
  });
  return { firebaseUser, dbUser };
}

interface LeadStats {
  total: number;
  personalLoan: number;
  msmeLoan: number;
  goldLoan: number;
}

const EMPTY_LEAD_STATS: LeadStats = {
  total: 0,
  personalLoan: 0,
  msmeLoan: 0,
  goldLoan: 0,
};

async function getLeadStatsMap(dsaIds?: string[]): Promise<Record<string, LeadStats>> {
  const match = dsaIds && dsaIds.length > 0 ? { dsaId: { $in: dsaIds } } : {};
  const rows = await LeadModel.aggregate<{
    _id: string;
    total: number;
    personalLoan: number;
    msmeLoan: number;
    goldLoan: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: '$dsaId',
        total: { $sum: 1 },
        personalLoan: { $sum: { $cond: [{ $eq: ['$loanType', 'Personal Loan'] }, 1, 0] } },
        msmeLoan: { $sum: { $cond: [{ $eq: ['$loanType', 'MSME Loan'] }, 1, 0] } },
        goldLoan: { $sum: { $cond: [{ $eq: ['$loanType', 'Gold Loan'] }, 1, 0] } },
      },
    },
  ]);

  const map: Record<string, LeadStats> = {};
  for (const r of rows) {
    map[String(r._id)] = {
      total: r.total,
      personalLoan: r.personalLoan,
      msmeLoan: r.msmeLoan,
      goldLoan: r.goldLoan,
    };
  }
  return map;
}

function serializeLead(doc: ILead) {
  return {
    id: String(doc._id),
    leadRef: doc.leadRef,
    dsaId: doc.dsaId,
    dsaCode: doc.dsaCode,
    dsaEmail: doc.dsaEmail,
    dsaName: doc.dsaName,
    loanType: doc.loanType,
    loanAmount: doc.loanAmount,
    customerName: doc.customerName,
    customerMobile: doc.customerMobile,
    city: doc.city,
    notes: doc.notes,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function serializeDsa(doc: IDsa, leadStats?: LeadStats) {
  return {
    id: String(doc._id),
    referenceNo: doc.referenceNo,
    dsaCode: doc.dsaCode,
    status: doc.status,
    fullName: doc.fullName,
    category: doc.category,
    email: doc.email,
    phone: doc.phone,
    pan: doc.pan,
    businessName: doc.businessName,
    city: doc.city,
    address: doc.address,
    bankName: doc.bankName,
    bankAccountNumber: doc.bankAccountNumber,
    ifsc: doc.ifsc,
    kycFileName: doc.kycFileName,
    kycDocId: doc.kycDocId,
    chequeFileName: doc.chequeFileName,
    chequeDocId: doc.chequeDocId,
    panEntityType: doc.panEntityType,
    panVerifiedByAdmin: Boolean(doc.panVerifiedByAdmin),
    aadhaarMasked: doc.aadhaarMasked,
    aadhaarVerified: Boolean(doc.aadhaarVerified),
    aadhaarName: doc.aadhaarName,
    remarks: doc.remarks,
    leadStats: leadStats || EMPTY_LEAD_STATS,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

// ==================== HEALTH & CAPTCHA ====================
app.get('/api/health', (_req, res) => {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  res.json({
    ok: mongoose.connection.readyState === 1,
    dbState: states[mongoose.connection.readyState] || 'unknown',
  });
});

app.post('/api/auth/verify-captcha', captchaRateLimit, async (req, res) => {
  const token = String(req.body?.captchaToken || '').trim();
  const ok = await verifyRecaptchaToken(token);
  if (!ok) {
    res.status(400).json({ ok: false, error: 'Please complete the Google reCAPTCHA verification.' });
    return;
  }
  res.json({ ok: true });
});

// ==================== AUTH (FIREBASE JWT ONLY) ====================
// Cryptographically verifies Firebase ID token before syncing user to MongoDB
app.post('/api/auth/firebase-sync', authSyncRateLimit, async (req, res) => {
  try {
    const firebaseUser = await verifyBearerToken(req);
    if (!firebaseUser) {
      res.status(401).json({ error: 'Valid Firebase ID token is required.' });
      return;
    }

    const normalized = firebaseUser.email;
    const displayName =
      String(req.body?.name || firebaseUser.name || normalized.split('@')[0]).trim();
    const isConfiguredAdmin = ADMIN_EMAILS.includes(normalized);

    let user = await UserModel.findOne({
      $or: [{ firebaseUid: firebaseUser.uid }, { email: normalized }],
    });

    if (!user) {
      user = await UserModel.create({
        firebaseUid: firebaseUser.uid,
        email: normalized,
        name: displayName,
        role: isConfiguredAdmin ? 'ADMIN' : 'DSA',
      });
    } else {
      if (!user.firebaseUid) user.firebaseUid = firebaseUser.uid;
      if (displayName && !user.name) user.name = displayName;
      if (isConfiguredAdmin && user.role !== 'ADMIN') user.role = 'ADMIN';
      await user.save();
    }

    res.json({
      user: {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Firebase sync error:', err);
    res.status(500).json({ error: 'Failed to sync Firebase user with MongoDB.' });
  }
});

// ==================== REAL DOCUMENT STORAGE (PROTECTED + MAGIC-BYTE CHECKED) ====================
app.post('/api/documents/upload', uploadRateLimit, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file uploaded.' });
      return;
    }
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowedMimes.includes(file.mimetype)) {
      res.status(400).json({ error: 'Only PDF, JPG, and PNG files are allowed.' });
      return;
    }
    if (!hasValidMagicBytes(file.buffer, file.mimetype)) {
      res.status(400).json({
        error: 'File content does not match declared file type (magic-byte check failed).',
      });
      return;
    }

    const firebaseUser = await verifyBearerToken(req);
    const rawDocType = String(req.body?.docType || 'OTHER').toUpperCase();
    const docType = rawDocType === 'PAN' || rawDocType === 'CHEQUE' ? rawDocType : 'OTHER';

    const saved = await DocumentFileModel.create({
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      docType,
      uploadedByEmail: firebaseUser?.email,
      data: file.buffer,
    });

    res.status(201).json({
      id: String(saved._id),
      fileName: saved.fileName,
      mimeType: saved.mimeType,
      sizeKb: saved.sizeKb,
    });
  } catch (err) {
    console.error('Document upload error:', err);
    res.status(500).json({ error: 'Failed to upload document.' });
  }
});

// Issues a short-lived (5-minute) signed URL token after verifying Admin or document owner
app.post('/api/documents/:id/signed-url', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const doc = await DocumentFileModel.findById(req.params.id).select('_id uploadedByEmail');
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const isAdmin = auth.dbUser?.role === 'ADMIN';
    if (!isAdmin) {
      const ownsDoc =
        doc.uploadedByEmail?.toLowerCase() === auth.firebaseUser.email ||
        Boolean(
          await DsaModel.exists({
            email: auth.firebaseUser.email,
            $or: [{ kycDocId: String(doc._id) }, { chequeDocId: String(doc._id) }],
          })
        );
      if (!ownsDoc) {
        res.status(403).json({ error: 'Access denied to this document.' });
        return;
      }
    }

    const signedToken = jwt.sign(
      { docId: String(doc._id), purpose: 'doc_view' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    res.json({ token: signedToken, expiresInSeconds: 300 });
  } catch {
    res.status(404).json({ error: 'Document not found.' });
  }
});

app.get('/api/documents/:id', async (req, res) => {
  try {
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    let authorized = false;

    if (queryToken) {
      try {
        const decoded = jwt.verify(queryToken, JWT_SECRET) as jwt.JwtPayload;
        if (decoded.purpose === 'doc_view' && decoded.docId === req.params.id) {
          authorized = true;
        }
      } catch {
        authorized = false;
      }
    }

    if (!authorized) {
      const auth = await resolveAuthUser(req);
      if (auth) {
        if (auth.dbUser?.role === 'ADMIN') {
          authorized = true;
        } else {
          const ownsDoc = Boolean(
            await DsaModel.exists({
              email: auth.firebaseUser.email,
              $or: [{ kycDocId: req.params.id }, { chequeDocId: req.params.id }],
            })
          );
          authorized = ownsDoc;
        }
      }
    }

    if (!authorized) {
      res.status(401).json({ error: 'Valid signed link or authorization required to view document.' });
      return;
    }

    const doc = await DocumentFileModel.findById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${doc.fileName.replace(/["\r\n]/g, '')}"`
    );
    res.send(doc.data);
  } catch {
    res.status(404).json({ error: 'Document not found.' });
  }
});

// ==================== DSAs (PROTECTED BY FIREBASE JWT) ====================
app.get('/api/dsas', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!auth.dbUser || auth.dbUser.role !== 'ADMIN') {
      const own = await DsaModel.find({ email: auth.firebaseUser.email }).sort({ createdAt: -1 });
      const statsMap = await getLeadStatsMap(own.map((d) => String(d._id)));
      res.json(own.map((d) => serializeDsa(d, statsMap[String(d._id)])));
      return;
    }

    const list = await DsaModel.find().sort({ createdAt: -1 });
    const statsMap = await getLeadStatsMap();
    res.json(list.map((d) => serializeDsa(d, statsMap[String(d._id)])));
  } catch (err) {
    console.error('List DSAs error:', err);
    res.status(500).json({ error: 'Failed to load DSA records.' });
  }
});

app.get('/api/dsas/:id', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const item = await DsaModel.findById(req.params.id);
    if (!item) {
      res.status(404).json({ error: 'DSA not found.' });
      return;
    }

    const isAdmin = auth.dbUser?.role === 'ADMIN';
    if (!isAdmin && item.email.toLowerCase() !== auth.firebaseUser.email) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const statsMap = await getLeadStatsMap([String(item._id)]);
    res.json(serializeDsa(item, statsMap[String(item._id)]));
  } catch {
    res.status(404).json({ error: 'DSA not found.' });
  }
});

app.post('/api/dsas', dsaRegisterRateLimit, async (req, res) => {
  try {
    const body = req.body || {};
    if (RECAPTCHA_SECRET_KEY) {
      const captchaOk = await verifyRecaptchaToken(String(body.captchaToken || ''));
      if (!captchaOk) {
        res.status(400).json({ error: 'Please complete the Google reCAPTCHA verification.' });
        return;
      }
    }
    const year = new Date().getFullYear();
    const refSeq = await getNextSequence(`dsa_ref_${year}`);
    const referenceNo = `RML-APP-${year}-${String(refSeq).padStart(4, '0')}`;
    const status = body.asDraft ? 'Draft' : 'Pending';

    const created = await DsaModel.create({
      referenceNo,
      status,
      fullName: body.fullName,
      category: body.category || 'Individual',
      email: body.email,
      phone: body.phone || '',
      pan: body.pan || '',
      businessName: body.businessName || body.fullName,
      city: body.city || '',
      address: body.address,
      bankName: body.bankName || '',
      bankAccountNumber: body.bankAccountNumber,
      ifsc: body.ifsc || '',
      kycFileName: body.kycFileName,
      kycDocId: body.kycDocId,
      chequeFileName: body.chequeFileName,
      chequeDocId: body.chequeDocId,
      panEntityType: body.panEntityType,
      panVerifiedByAdmin: false,
      aadhaarMasked: body.aadhaarMasked,
      aadhaarVerified: Boolean(body.aadhaarVerified),
      aadhaarName: body.aadhaarName,
    });

    res.status(201).json(serializeDsa(created));
  } catch (err) {
    console.error('Create DSA error:', err);
    res.status(400).json({ error: 'Failed to save DSA record.' });
  }
});

app.patch('/api/dsas/:id/status', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (auth.dbUser?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to update DSA status.' });
      return;
    }

    const { status, remarks } = req.body || {};
    if (!['Draft', 'Pending', 'Active', 'Rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    const existing = await DsaModel.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'DSA not found.' });
      return;
    }

    existing.status = status;
    if (remarks !== undefined) existing.remarks = String(remarks);

    if (status === 'Active' && !existing.dsaCode) {
      const year = new Date().getFullYear();
      const codeSeq = await getNextSequence(`dsa_code_${year}`);
      existing.dsaCode = `RML-DSA-${year}-${String(codeSeq).padStart(4, '0')}`;
    }

    await existing.save();
    res.json(serializeDsa(existing));
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ error: 'Failed to update DSA status.' });
  }
});

// ==================== FREE KYC VERIFICATION ====================
app.post('/api/kyc/verify-aadhaar-xml', uploadRateLimit, upload.single('file'), (req, res) => {
  try {
    const file = req.file;
    const shareCode = String(req.body?.shareCode || '').trim();
    if (!file) {
      res.status(400).json({ error: 'Please upload a UIDAI Offline e-KYC .zip or .xml file.' });
      return;
    }

    let xmlContent = '';
    const lowerName = file.originalname.toLowerCase();

    if (lowerName.endsWith('.zip')) {
      if (!shareCode) {
        res.status(400).json({ error: 'Enter the 4-digit share code used when downloading the UIDAI ZIP.' });
        return;
      }
      try {
        const zip = new AdmZip(file.buffer);
        const xmlEntry = zip.getEntries().find((e) => e.entryName.toLowerCase().endsWith('.xml'));
        if (!xmlEntry) {
          res.status(400).json({ error: 'No XML file found inside the uploaded ZIP archive.' });
          return;
        }
        const extracted = zip.readFile(xmlEntry, shareCode);
        if (!extracted) {
          res.status(400).json({ error: 'Invalid share code or corrupted UIDAI ZIP file.' });
          return;
        }
        xmlContent = extracted.toString('utf8');
      } catch {
        res.status(400).json({ error: 'Could not decrypt ZIP. Please verify your 4-digit share code.' });
        return;
      }
    } else if (lowerName.endsWith('.xml')) {
      xmlContent = file.buffer.toString('utf8');
    } else {
      res.status(400).json({ error: 'Only UIDAI Offline e-KYC .zip or .xml files are supported.' });
      return;
    }

    if (!/<OfflinePaperlessKyc\b/i.test(xmlContent)) {
      res.status(400).json({ error: 'File is not a valid UIDAI Offline Paperless e-KYC XML document.' });
      return;
    }

    const referenceId = getXmlAttr(xmlContent, 'OfflinePaperlessKyc', 'referenceId');
    const last4 = referenceId.slice(0, 4);
    const maskedAadhaar = /^\d{4}$/.test(last4) ? `XXXX-XXXX-${last4}` : 'XXXX-XXXX-XXXX';
    const name = getXmlAttr(xmlContent, 'Poi', 'name');
    const dob = getXmlAttr(xmlContent, 'Poi', 'dob');
    const gender = getXmlAttr(xmlContent, 'Poi', 'gender');
    const house = getXmlAttr(xmlContent, 'Poa', 'house');
    const street = getXmlAttr(xmlContent, 'Poa', 'street');
    const loc = getXmlAttr(xmlContent, 'Poa', 'loc');
    const vtc = getXmlAttr(xmlContent, 'Poa', 'vtc');
    const dist = getXmlAttr(xmlContent, 'Poa', 'dist');
    const state = getXmlAttr(xmlContent, 'Poa', 'state');
    const pc = getXmlAttr(xmlContent, 'Poa', 'pc');
    const hasDigitalSignature = /<Signature\b/i.test(xmlContent);

    const address = [house, street, loc, vtc, dist, state, pc].filter(Boolean).join(', ');
    const city = dist || vtc || '';

    res.json({
      verified: true,
      maskedAadhaar,
      name,
      dob,
      gender,
      city,
      address,
      hasDigitalSignature,
    });
  } catch (err) {
    console.error('Aadhaar XML verification error:', err);
    res.status(500).json({ error: 'Failed to process UIDAI Offline XML file.' });
  }
});

app.patch('/api/dsas/:id/verify-pan', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (auth.dbUser?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to verify PAN.' });
      return;
    }

    const existing = await DsaModel.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'DSA not found.' });
      return;
    }
    existing.panVerifiedByAdmin = Boolean(req.body?.verified ?? true);
    await existing.save();
    res.json(serializeDsa(existing));
  } catch (err) {
    console.error('Verify PAN error:', err);
    res.status(500).json({ error: 'Failed to update PAN verification status.' });
  }
});

// ==================== LEADS (PERSONAL / MSME / GOLD LOAN) ====================
const VALID_LOAN_TYPES: LoanType[] = ['Personal Loan', 'MSME Loan', 'Gold Loan'];
const VALID_LEAD_STATUSES: LeadStatus[] = ['New', 'In Review', 'Approved', 'Disbursed', 'Rejected'];

app.get('/api/leads', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const isAdmin = auth.dbUser?.role === 'ADMIN';
    const filter: Record<string, unknown> = {};
    if (!isAdmin) {
      filter.dsaEmail = auth.firebaseUser.email;
    } else if (typeof req.query.dsaId === 'string' && req.query.dsaId.trim()) {
      filter.dsaId = req.query.dsaId.trim();
    }

    if (
      typeof req.query.loanType === 'string' &&
      VALID_LOAN_TYPES.includes(req.query.loanType as LoanType)
    ) {
      filter.loanType = req.query.loanType;
    }

    const list = await LeadModel.find(filter).sort({ createdAt: -1 });
    res.json(list.map(serializeLead));
  } catch (err) {
    console.error('List leads error:', err);
    res.status(500).json({ error: 'Failed to load leads.' });
  }
});

app.post('/api/leads', leadCreateRateLimit, async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = req.body || {};
    const loanType = body.loanType as LoanType;
    const loanAmount = Number(body.loanAmount);
    const customerName = String(body.customerName || '').trim();
    const customerMobile = String(body.customerMobile || '').trim();
    const city = String(body.city || '').trim();
    const notes = body.notes ? String(body.notes).trim() : undefined;

    if (!VALID_LOAN_TYPES.includes(loanType)) {
      res.status(400).json({ error: 'Loan type must be Personal Loan, MSME Loan, or Gold Loan.' });
      return;
    }
    if (!customerName || !customerMobile || !Number.isFinite(loanAmount) || loanAmount <= 0) {
      res.status(400).json({ error: 'Customer name, mobile number, and positive loan amount are required.' });
      return;
    }

    const isAdmin = auth.dbUser?.role === 'ADMIN';
    const dsa = isAdmin && body.dsaId
      ? await DsaModel.findById(body.dsaId)
      : await DsaModel.findOne({ email: auth.firebaseUser.email, status: 'Active' });

    if (!dsa || dsa.status !== 'Active' || !dsa.dsaCode) {
      res.status(403).json({
        error: 'Only Active DSA partners with an approved DSA code can generate leads.',
      });
      return;
    }

    const year = new Date().getFullYear();
    const seq = await getNextSequence(`dsa_lead_${year}`);
    const leadRef = `RML-LD-${year}-${String(seq).padStart(4, '0')}`;

    const created = await LeadModel.create({
      leadRef,
      dsaId: String(dsa._id),
      dsaCode: dsa.dsaCode,
      dsaEmail: dsa.email,
      dsaName: dsa.fullName,
      loanType,
      loanAmount,
      customerName,
      customerMobile,
      city: city || dsa.city || '',
      notes,
      status: 'New',
    });

    res.status(201).json(serializeLead(created));
  } catch (err) {
    console.error('Create lead error:', err);
    res.status(400).json({ error: 'Failed to create lead.' });
  }
});

app.patch('/api/leads/:id/status', async (req, res) => {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (auth.dbUser?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Admin access required to update lead status.' });
      return;
    }

    const status = req.body?.status as LeadStatus;
    if (!VALID_LEAD_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid lead status.' });
      return;
    }

    const existing = await LeadModel.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    existing.status = status;
    await existing.save();
    res.json(serializeLead(existing));
  } catch (err) {
    console.error('Update lead status error:', err);
    res.status(500).json({ error: 'Failed to update lead status.' });
  }
});

if (!process.env.VERCEL) {
  connectDb()
    .then(() => console.log('Connected to MongoDB'))
    .catch((err) =>
      console.error('MongoDB connection failed:', err instanceof Error ? err.message : err)
    )
    .finally(() => {
      app.listen(PORT, () => {
        console.log(`Ramoli DSA backend running on http://localhost:${PORT}`);
      });
    });
}

export default app;

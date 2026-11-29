import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { DsaModel } from '../src/models/Dsa';
import { UserModel } from '../src/models/User';
import { DocumentFileModel } from '../src/models/DocumentFile';
import { CounterModel } from '../src/models/Counter';
import { LeadModel } from '../src/models/Lead';
import { verifyFirebaseIdToken } from '../src/lib/verifyFirebaseToken';
import { hasValidMagicBytes } from '../src/lib/security';

test('UserModel defaults role to DSA and normalizes email to lowercase', () => {
  const user = new UserModel({
    email: '  Partner@Example.IN ',
    name: 'Test Partner',
  });
  const err = user.validateSync();
  assert.equal(err, undefined);
  assert.equal(user.role, 'DSA');
  assert.equal(user.email, 'partner@example.in');
});

test('UserModel rejects invalid roles outside ADMIN | DSA', () => {
  const user = new UserModel({
    email: 'bad@example.com',
    name: 'Bad Role',
    role: 'SUPER_ROOT' as unknown as 'ADMIN',
  });
  const err = user.validateSync();
  assert.ok(err);
  assert.ok(err.errors.role);
});

test('DsaModel validates required fields and normalizes PAN, IFSC, and email', () => {
  const dsa = new DsaModel({
    referenceNo: 'RML-APP-2026-0001',
    fullName: 'Rajesh Mehta',
    category: 'Proprietorship',
    email: 'Rajesh@Test.IN',
    phone: '9876543210',
    pan: 'abcpm1234f',
    businessName: 'Mehta FinCorp',
    city: 'Mumbai',
    address: '101 MG Road',
    bankName: 'HDFC Bank',
    bankAccountNumber: '50100234567890',
    ifsc: 'hdfc0000143',
  });
  const err = dsa.validateSync();
  assert.equal(err, undefined);
  assert.equal(dsa.status, 'Pending');
  assert.equal(dsa.email, 'rajesh@test.in');
  assert.equal(dsa.pan, 'ABCPM1234F');
  assert.equal(dsa.ifsc, 'HDFC0000143');
});

test('DsaModel rejects missing mandatory fields and invalid status enum', () => {
  const incomplete = new DsaModel({ status: 'UNKNOWN' as unknown as 'Pending' });
  const err = incomplete.validateSync();
  assert.ok(err);
  assert.ok(err.errors.referenceNo);
  assert.ok(err.errors.fullName);
  assert.ok(err.errors.email);
  assert.ok(err.errors.businessName);
  assert.ok(err.errors.address);
  assert.ok(err.errors.bankAccountNumber);
  assert.ok(err.errors.status);
});

test('DocumentFileModel validates PDF/image document metadata and buffer', () => {
  const doc = new DocumentFileModel({
    fileName: 'pan_card.pdf',
    mimeType: 'application/pdf',
    sizeKb: 120,
    docType: 'PAN',
    data: Buffer.from('%PDF-1.4 test'),
  });
  assert.equal(doc.validateSync(), undefined);

  const missingData = new DocumentFileModel({ fileName: 'empty.pdf' });
  const err = missingData.validateSync();
  assert.ok(err);
  assert.ok(err.errors.mimeType);
  assert.ok(err.errors.sizeKb);
  assert.ok(err.errors.data);
});

test('CounterModel initializes sequence default to 0', () => {
  const counter = new CounterModel({ _id: 'dsa_code_2026' });
  assert.equal(counter.validateSync(), undefined);
  assert.equal(counter.seq, 0);
});

test('verifyFirebaseIdToken rejects malformed and forged HS256 tokens', async () => {
  await assert.rejects(
    () => verifyFirebaseIdToken('not-a-jwt'),
    /Invalid Firebase ID token format/
  );

  const forged = jwt.sign({ sub: 'fake-uid', email: 'abhi@gmail.com' }, 'attacker-secret', {
    algorithm: 'HS256',
  });
  await assert.rejects(
    () => verifyFirebaseIdToken(forged),
    /Invalid Firebase ID token format/
  );
});

test('LeadModel validates Personal, MSME, and Gold Loan types and rejects invalid ones', () => {
  const validLead = new LeadModel({
    leadRef: 'RML-LD-2026-0001',
    dsaId: 'dsa-1',
    dsaCode: 'RML-DSA-2026-0001',
    dsaEmail: 'dsa@example.com',
    dsaName: 'Test DSA',
    loanType: 'MSME Loan',
    loanAmount: 500000,
    customerName: 'Amit Patel',
    customerMobile: '9876543210',
    city: 'Mumbai',
  });
  assert.equal(validLead.validateSync(), undefined);
  assert.equal(validLead.status, 'New');

  const invalidLoan = new LeadModel({
    leadRef: 'RML-LD-2026-0002',
    dsaId: 'dsa-1',
    dsaCode: 'RML-DSA-2026-0001',
    dsaEmail: 'dsa@example.com',
    dsaName: 'Test DSA',
    loanType: 'Crypto Loan' as unknown as 'Personal Loan',
    loanAmount: -100,
    customerName: 'Bad',
    customerMobile: '9876543210',
  });
  const err = invalidLoan.validateSync();
  assert.ok(err);
  assert.ok(err.errors.loanType);
  assert.ok(err.errors.loanAmount);
});

test('hasValidMagicBytes accepts genuine PDF/JPG/PNG and blocks spoofed files', () => {
  const pdf = Buffer.from('%PDF-1.7\n...');
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const spoofedHtml = Buffer.from('<script>alert(1)</script>');

  assert.equal(hasValidMagicBytes(pdf, 'application/pdf'), true);
  assert.equal(hasValidMagicBytes(jpg, 'image/jpeg'), true);
  assert.equal(hasValidMagicBytes(png, 'image/png'), true);

  assert.equal(hasValidMagicBytes(spoofedHtml, 'image/png'), false);
  assert.equal(hasValidMagicBytes(spoofedHtml, 'application/pdf'), false);
  assert.equal(hasValidMagicBytes(pdf, 'image/jpeg'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { DsaModel } from '../src/models/Dsa';
import { UserModel } from '../src/models/User';
import { DocumentFileModel } from '../src/models/DocumentFile';
import { CounterModel } from '../src/models/Counter';
import { LeadModel } from '../src/models/Lead';
import { RateLimitModel } from '../src/models/RateLimit';
import { verifyFirebaseIdToken } from '../src/lib/verifyFirebaseToken';
import {
  hasValidMagicBytes,
  createPersistentRateLimiter,
  RateLimitStore,
} from '../src/lib/security';
import type { Request, Response } from 'express';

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

test('RateLimitModel validates key, count, and TTL expiresAt field', () => {
  const valid = new RateLimitModel({
    _id: 'verify-captcha:1.2.3.4:100',
    count: 3,
    expiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal(valid.validateSync(), undefined);

  const missingExpiry = new RateLimitModel({ _id: 'bad-key', count: 1 });
  const err = missingExpiry.validateSync();
  assert.ok(err);
  assert.ok(err.errors.expiresAt);
});

test('createPersistentRateLimiter persists counts across instances and enforces 429 + Retry-After', async () => {
  const sharedDb = new Map<string, number>();
  const mockStore: RateLimitStore = {
    async increment(key: string): Promise<number> {
      const nextVal = (sharedDb.get(key) || 0) + 1;
      sharedDb.set(key, nextVal);
      return nextVal;
    },
  };

  // Simulate two separate serverless instances sharing the same persistent store
  const instanceA = createPersistentRateLimiter({
    bucket: 'test-bucket',
    maxRequests: 2,
    windowMs: 60_000,
    store: mockStore,
  });
  const instanceB = createPersistentRateLimiter({
    bucket: 'test-bucket',
    maxRequests: 2,
    windowMs: 60_000,
    store: mockStore,
  });

  const makeMock = () => {
    const headers: Record<string, string> = {};
    let statusCode = 200;
    let body: unknown = null;
    let nextCalled = false;

    const req = {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Request;

    const res = {
      setHeader(name: string, val: string) {
        headers[name] = val;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;

    const next = () => {
      nextCalled = true;
    };

    return { req, res, next, getState: () => ({ headers, statusCode, body, nextCalled }) };
  };

  // Request 1 on Instance A -> allowed (remaining 1)
  const r1 = makeMock();
  await instanceA(r1.req, r1.res, r1.next);
  assert.equal(r1.getState().nextCalled, true);
  assert.equal(r1.getState().headers['X-RateLimit-Limit'], '2');
  assert.equal(r1.getState().headers['X-RateLimit-Remaining'], '1');

  // Request 2 on Instance B (simulated cold start) -> allowed (remaining 0)
  const r2 = makeMock();
  await instanceB(r2.req, r2.res, r2.next);
  assert.equal(r2.getState().nextCalled, true);
  assert.equal(r2.getState().headers['X-RateLimit-Remaining'], '0');

  // Request 3 on Instance A -> blocked with 429 + Retry-After
  const r3 = makeMock();
  await instanceA(r3.req, r3.res, r3.next);
  assert.equal(r3.getState().nextCalled, false);
  assert.equal(r3.getState().statusCode, 429);
  assert.ok(Number(r3.getState().headers['Retry-After']) >= 1);
});

test('createPersistentRateLimiter fails open when backing store throws', async () => {
  const brokenStore: RateLimitStore = {
    async increment(): Promise<number> {
      throw new Error('Simulated transient MongoDB timeout');
    },
  };
  const limiter = createPersistentRateLimiter({
    bucket: 'fail-open',
    maxRequests: 1,
    windowMs: 60_000,
    store: brokenStore,
  });

  let nextCalled = false;
  const req = { headers: {}, socket: { remoteAddress: '127.0.0.1' } } as unknown as Request;
  const res = {
    setHeader() {},
    status() {
      return this;
    },
    json() {
      return this;
    },
  } as unknown as Response;

  await limiter(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

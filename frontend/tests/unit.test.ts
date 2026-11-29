import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maskAccountNumber,
  maskPan,
  statusBadgeClass,
  validatePanForCategory,
} from '../lib/types.ts';
import {
  validatePanOcrText,
  validateChequeOcrText,
  extractPanCandidates,
} from '../lib/docValidator.ts';

test('validatePanForCategory accepts valid Individual / Proprietorship PAN (4th char P)', () => {
  const ind = validatePanForCategory('ABCPM1234F', 'Individual');
  assert.equal(ind.valid, true);
  assert.equal(ind.entityType, 'Individual / Proprietorship');
  assert.equal(ind.warning, undefined);

  const prop = validatePanForCategory('abcpm1234f', 'Proprietorship');
  assert.equal(prop.valid, true);
  assert.equal(prop.warning, undefined);
});

test('validatePanForCategory accepts valid Company (C) and Partnership/LLP (F) PANs', () => {
  const comp = validatePanForCategory('AABCS9182Q', 'Company');
  assert.equal(comp.valid, true);
  assert.equal(comp.entityType, 'Company');
  assert.equal(comp.warning, undefined);

  const llp = validatePanForCategory('AAJFA7742M', 'LLP');
  assert.equal(llp.valid, true);
  assert.equal(llp.entityType, 'Partnership / LLP');
  assert.equal(llp.warning, undefined);
});

test('validatePanForCategory warns when PAN entity code mismatches selected category', () => {
  const mismatch1 = validatePanForCategory('AABCS9182Q', 'Individual');
  assert.equal(mismatch1.valid, true);
  assert.match(mismatch1.warning || '', /Company/);

  const mismatch2 = validatePanForCategory('ABCPM1234F', 'Company');
  assert.equal(mismatch2.valid, true);
  assert.match(mismatch2.warning || '', /Individual/);

  const mismatch3 = validatePanForCategory('ABCPM1234F', 'Partnership');
  assert.equal(mismatch3.valid, true);
  assert.match(mismatch3.warning || '', /Partnership/);
});

test('validatePanForCategory rejects malformed PAN numbers', () => {
  assert.equal(validatePanForCategory('', 'Individual').valid, false);
  assert.equal(validatePanForCategory('ABC123', 'Individual').valid, false);
  assert.equal(validatePanForCategory('12345ABCD1', 'Individual').valid, false);
  assert.equal(validatePanForCategory('ABCPM12345', 'Individual').valid, false);
});

test('maskPan masks middle characters while preserving prefix and suffix', () => {
  assert.equal(maskPan('ABCPM1234F'), 'ABXXXXX34F');
  assert.equal(maskPan(''), '—');
  assert.equal(maskPan('123'), '123');
});

test('maskAccountNumber masks all digits except last 4', () => {
  assert.equal(maskAccountNumber('50200049182734'), '••••••••••2734');
  assert.equal(maskAccountNumber('1234'), '••••1234');
  assert.equal(maskAccountNumber(''), '—');
});

test('statusBadgeClass maps every DSA status to its CSS badge class', () => {
  assert.equal(statusBadgeClass('Draft'), 'badge-draft');
  assert.equal(statusBadgeClass('Pending'), 'badge-clarification');
  assert.equal(statusBadgeClass('Active'), 'badge-active');
  assert.equal(statusBadgeClass('Rejected'), 'badge-rejected');
});

test('validatePanOcrText accepts genuine Indian PAN card text and extracts PAN', () => {
  const samplePanText = `
    INCOME TAX DEPARTMENT
    GOVT. OF INDIA
    Permanent Account Number Card
    ABCPM1234F
    Name: RAJESH MEHTA
  `;
  const res = validatePanOcrText(samplePanText);
  assert.equal(res.valid, true);
  assert.equal(res.extractedPan, 'ABCPM1234F');

  const matched = validatePanOcrText(samplePanText, 'abcpm1234f');
  assert.equal(matched.valid, true);
  assert.equal(matched.extractedPan, 'ABCPM1234F');
});

test('validatePanOcrText rejects non-PAN documents and mismatched PAN numbers', () => {
  const randomInvoice = 'Tax Invoice #1024 Total Amount Rs 5000 Thank you for shopping';
  assert.equal(validatePanOcrText(randomInvoice).valid, false);

  const panWithoutHeader = 'Random note containing ABCPM1234F without official header';
  assert.equal(validatePanOcrText(panWithoutHeader).valid, false);

  const validPanCard = 'INCOME TAX DEPARTMENT GOVT. OF INDIA Permanent Account Number ABCPM1234F';
  const mismatch = validatePanOcrText(validPanCard, 'XYZPB9999K');
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.error || '', /PAN mismatch/);
});

test('validateChequeOcrText accepts valid cancelled cheque and rejects unrelated docs', () => {
  const chequeText = 'HDFC BANK PAY OR BEARER RUPEES CANCELLED IFSC: HDFC0000143 A/C 5010023456';
  const ok = validateChequeOcrText(chequeText, 'HDFC0000143');
  assert.equal(ok.valid, true);
  assert.equal(ok.extractedIfsc, 'HDFC0000143');

  const ifscMismatch = validateChequeOcrText(chequeText, 'SBIN0001234');
  assert.equal(ifscMismatch.valid, false);
  assert.match(ifscMismatch.error || '', /IFSC mismatch/);

  const unrelated = 'Hello world this is a random selfie or screenshot text';
  assert.equal(validateChequeOcrText(unrelated).valid, false);
});

test('validatePanOcrText accepts DigiLocker PAN cards and noisy real-photo OCR', () => {
  const digiLockerText = 'DIGILOCKER VERIFIED PAN VERIFICATION RECORD Name: ANITA SHARMA ABCPA5021K';
  const dl = validatePanOcrText(digiLockerText);
  assert.equal(dl.valid, true);
  assert.equal(dl.extractedPan, 'ABCPA5021K');

  // Common OCR confusion on real camera photo (O instead of 0, extra space)
  const noisyPhoto = 'GOVT OF INDIA Permanent Account ABCPM 123OF Signature';
  const repaired = extractPanCandidates(noisyPhoto);
  assert.ok(repaired.includes('ABCPM1230F'));
  assert.equal(validatePanOcrText(noisyPhoto).valid, true);

  // If camera glare hides the blue header, exact entered PAN still passes
  const glarePhoto = 'RAJESH KUMAR 14/05/1992 ABCPM1234F';
  assert.equal(validatePanOcrText(glarePhoto, 'ABCPM1234F').valid, true);
  // Without entered PAN or header, random text still fails
  assert.equal(validatePanOcrText(glarePhoto).valid, false);
});

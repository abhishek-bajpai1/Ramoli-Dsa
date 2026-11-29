import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maskAccountNumber,
  maskPan,
  statusBadgeClass,
  validatePanForCategory,
} from '../lib/types.ts';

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

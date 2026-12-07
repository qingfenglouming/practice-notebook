import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const C = require('../core.js');
const now = Date.parse('2026-12-07T12:00:00Z');
const base = () => structuredClone(C.demo(now).records[0]);

test('absolute deadlines survive a long pause and future starts remain unstarted', () => {
  const r = base();
  r.startAt = new Date(now).toISOString();
  assert.equal(C.timing(r, now + 60 * 60000).remainingMs, 120 * 60000);
  assert.equal(C.timing(r, now + 166 * 60000).status, 'soon');
  assert.equal(C.timing(r, now + 180 * 60000).status, 'expired');
  assert.equal(C.timing(r, now + 250 * 60000).ratio, 1);
  assert.equal(C.timing(r, now - 1000).status, 'scheduled');
  r.startAt = '';
  assert.equal(C.timing(r, now).status, 'unknown');
});

test('a zero-price filter never establishes free use while costs remain unknown', () => {
  const r = base(); r.fees.detailPrice = '';
  assert.equal(C.feeState(r).status, 'unknown');
  r.fees.detailPrice = '0'; r.fees.checked = true;
  assert.equal(C.feeState(r).status, 'unknown');
  r.fees.thirdParty = 'free';
  assert.equal(C.feeState(r).status, 'free');
  r.fees.detailPrice = '50';
  assert.equal(C.feeState(r).status, 'paid');
  r.fees.detailPrice = '0'; r.fees.renewal = 'yes';
  assert.equal(C.feeState(r).status, 'paid');
});

test('build completion and points remain independent', () => {
  const r = base(); r.demo = false;
  const saved = C.normalize(r);
  assert.equal(saved.action.buildStatus, 'success');
  assert.equal(saved.credit.status, 'pending');
  assert.equal(C.creditedByDate([saved], C.localDate(now)), 0);
  r.credit = { status: 'credited', points: 30, date: '2026-12-08', note: 'Fictional detail' };
  const credited = C.normalize(r);
  assert.equal(C.creditedByDate([credited], '2026-12-07'), 0);
  assert.equal(C.creditedByDate([credited], '2026-12-08'), 30);
});

test('demo points are excluded from real totals', () => {
  const data = C.demo(now), day = C.localDate(now);
  assert.equal(C.creditedByDate(data.records, day), 0);
  assert.equal(C.creditedByDate(data.records, day, true), 10);
});

test('duplicates are blocked, editing the original is allowed', () => {
  const r = base(), duplicate = { ...r, id: 'another-id', objectKey: '  DEMO-ALPHA ' };
  assert.throws(() => C.upsert([r], duplicate), /已有记录/);
  const edited = C.upsert([r], { ...r, caseName: 'Edited case' });
  assert.equal(edited.length, 1);
  assert.equal(edited[0].caseName, 'Edited case');
  duplicate.periodValue = '2026-12-08';
  assert.equal(C.upsert([r], duplicate).length, 2);
});

test('unknown weekly periods are preserved and cannot justify repeating an object', () => {
  const r = base(); r.periodType = 'weekly'; r.periodValue = '';
  const saved = C.normalize(r);
  assert.equal(saved.periodValue, '');
  assert.match(C.periodLabel(saved), /未核实/);
  assert.throws(() => C.upsert([saved], { ...saved, id: 'second' }), /已有记录/);
});

test('one-time tasks retain the same lifetime key across dates', () => {
  const r = base(); r.periodType = 'once'; r.periodValue = '2026';
  const original = C.normalize(r);
  assert.equal(original.periodValue, 'lifetime');
  assert.throws(() => C.upsert([original], { ...r, id: 'another', periodValue: '2027' }), /已有记录/);
});

test('invalid evidence is rejected before persistence', () => {
  const r = base();
  assert.throws(() => C.normalize({ ...r, periodValue: '2026-02-30' }), /无效/);
  assert.throws(() => C.normalize({ ...r, action: { ...r.action, exitCode: 1 } }), /退出码0/);
  assert.throws(() => C.normalize({ ...r, durationMinutes: -1 }), /有效范围/);
  assert.throws(() => C.normalize({ ...r, fees: { ...r.fees, listPrice: '-1' } }), /非负金额/);
  assert.throws(() => C.normalize({ ...r, credit: { status: 'credited', points: 0, date: '2026-12-07' } }), /有效范围/);
  assert.throws(() => C.normalize({ ...r, credit: { status: 'credited', points: 30, date: '' } }), /为空/);
});

test('pending credits discard stale points and dates', () => {
  const r = base(); r.credit = { status: 'pending', points: 100, date: '2026-12-07', note: '' };
  const saved = C.normalize(r);
  assert.equal(saved.credit.points, null);
  assert.equal(saved.credit.date, '');
});

test('anonymous Markdown excludes all arbitrary text and object identifiers', () => {
  const r = base();
  r.caseName = 'PRIVATE_CASE'; r.taskName = 'PRIVATE_TASK'; r.objectKey = 'PRIVATE_OBJECT';
  r.action.notes = '<img src=x onerror=alert(1)> PRIVATE_NOTE'; r.action.artifact = 'PRIVATE_ARTIFACT';
  r.credit.note = 'PRIVATE_DETAIL'; r.periodType = 'weekly'; r.periodValue = 'PRIVATE_PERIOD';
  const report = C.anonymousMarkdown([r], '2026-12-07');
  assert.equal(report.includes('PRIVATE_'), false);
  assert.equal(report.includes('<img'), false);
  assert.match(report, /平台周期已填写/);
  assert.match(report, /退出码 0/);
  assert.ok(report.split('\n').length > 10);
});

test('local storage serialization round-trips without schema or evidence loss', () => {
  const data = C.demo(now);
  assert.deepEqual(C.validateState(JSON.parse(JSON.stringify(data))), data);
  assert.throws(() => C.validateState({ schemaVersion: 99, records: [] }), /版本/);
  assert.throws(() => C.validateState({ ...data, records: [data.records[0], data.records[0]] }), /重复/);
});

test('published example is entirely fictional and usable with the schema', async () => {
  const data = C.validateState(JSON.parse(await readFile(new URL('../example.json', import.meta.url), 'utf8')));
  assert.equal(data.records.length, 2);
  assert.equal(data.records.every(r => r.demo), true);
  assert.equal(C.creditedByDate(data.records, '2026-12-07'), 0);
});

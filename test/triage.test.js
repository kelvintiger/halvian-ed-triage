import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_CLOCK, BASE_PATIENTS, COVERAGE, SURGE_MINUTES, SURGE_PATIENTS,
  applyOverrides, evidenceKey, fairness, lwbs, median, moveTarget, recommend, rollingFairness, surgeQueue
} from '../public/triage.js';

test('coverage changes do not affect scores, order, reasoning inputs, or LWBS flags', () => {
  const swapped = BASE_PATIENTS.map(patient => ({
    ...patient, insurance: COVERAGE[(COVERAGE.indexOf(patient.insurance) + 1) % COVERAGE.length]
  }));
  const original = recommend(BASE_PATIENTS, BASE_CLOCK, false);
  const changed = recommend(swapped, BASE_CLOCK, false);
  assert.deepEqual(original, changed);
  assert.deepEqual(original.map(row => lwbs(row, false)), changed.map(row => lwbs(row, false)));
});

test('wait breaks ties between otherwise similar records and ranks an immediate case first', () => {
  const short = {...BASE_PATIENTS[5], id: 'A'};
  const long = {...short, id: 'B', arrival: short.arrival - 60 * 60_000};
  const immediate = {...BASE_PATIENTS[0], arrival: BASE_CLOCK};
  const rows = recommend([short, immediate, long], BASE_CLOCK, false);
  assert.deepEqual(rows.map(row => row.id), [immediate.id, 'B', 'A']);
  assert.notEqual(evidenceKey(rows[1].factors), evidenceKey(rows[2].factors));
});

test('fairness calculates exact median gaps and stays quiet at exactly ten minutes', () => {
  const groups = fairness(BASE_PATIENTS, BASE_CLOCK);
  assert.deepEqual(groups.map(group => group.count), [9, 6, 10, 2]);
  assert.deepEqual(groups.map(group => group.median), [48, 50, 66, 83]);
  assert.deepEqual(groups.map(group => group.gap), [0, 2, 18, 35]);
  assert.deepEqual(groups.filter(group => group.alert).map(group => group.insurance), ['Medicaid', 'Uninsured']);
  const synthetic = [
    {...BASE_PATIENTS[0], arrival: BASE_CLOCK},
    {...BASE_PATIENTS[1], arrival: BASE_CLOCK - 10 * 60_000}
  ];
  assert.equal(fairness(synthetic, BASE_CLOCK)[1].alert, false);
  assert.equal(fairness(synthetic, BASE_CLOCK)[3].median, null);
  assert.equal(median([4, 9]), 6.5);
});

test('surge recomputes waits and flags for the larger synthetic cohort', () => {
  const standard = recommend(BASE_PATIENTS, BASE_CLOCK, false);
  const surge = recommend(surgeQueue([...BASE_PATIENTS, ...SURGE_PATIENTS]), BASE_CLOCK + SURGE_MINUTES * 60_000, true);
  const standardArrival = new Map(standard.map(row => [row.id, row.arrival]));
  assert.equal(standard.length, 27);
  assert.equal(surge.length, 32);
  assert.equal(surge[0].acuity, 1);
  assert.ok(surge.filter(row => standardArrival.has(row.id)).every(row => row.arrival === standardArrival.get(row.id)));
  assert.ok(surge.filter(row => row.acuity === 1).every(row => row.wait <= 5));
  assert.equal(surge.some(row => row.id === 'ED-101'), false);
  assert.equal(surge.find(row => row.id === 'ED-104').wait, standard.find(row => row.id === 'ED-104').wait + SURGE_MINUTES);
  assert.ok(surge.filter(row => lwbs(row, true)).length > standard.filter(row => lwbs(row, false)).length);
  assert.equal(lwbs({acuity: 2, wait: 108}, false), null);
  assert.equal(lwbs({acuity: 4, wait: 100}, false).level, 'High');
});

test('the rolling fairness view uses the provider-seen time and exact four-hour demo medians', () => {
  const before = rollingFairness(BASE_CLOCK);
  const after = rollingFairness(BASE_CLOCK + SURGE_MINUTES * 60_000);
  assert.deepEqual(before.map(group => group.count), [4, 4, 4, 4]);
  assert.deepEqual(after.map(group => group.count), [5, 5, 5, 5]);
  assert.deepEqual(after.map(group => group.median), [39, 47, 43, 48]);
  assert.equal(after[3].gap, 9);
  assert.equal(after[3].alert, false);
  assert.equal(after[3].watch, true);
  assert.equal(after[1].watch, false);
  assert.deepEqual(rollingFairness(BASE_CLOCK + 6 * 60 * 60_000).map(group => group.count), [0, 0, 0, 0]);
});

test('the presentation patient has the charted measurements and all three ranking cues', () => {
  const patient = BASE_PATIENTS.find(record => record.displayId === 'PT-1042');
  const [record] = recommend([patient], BASE_CLOCK, false);
  assert.equal(patient.vitals.hr, 118);
  assert.equal(patient.vitals.spo2, 93);
  assert.equal(record.acuity, 2);
  assert.deepEqual(record.factors.cues, ['oxygen', 'chest-tightness', 'pulse']);
});

test('manual moves preserve original recommendations and support moving in both directions', () => {
  const recommendations = recommend(BASE_PATIENTS, BASE_CLOCK, false);
  const [, first, second] = recommendations;
  const up = {patientId: second.id, adjacentId: first.id, direction: 'up'};
  const down = {patientId: second.id, adjacentId: first.id, direction: 'down'};
  const after = applyOverrides(recommendations, [up]);
  assert.equal(after[1].queueRank, 2);
  assert.equal(after[1].aiRank, 3);
  assert.equal(after[1].id, second.id);
  assert.deepEqual(applyOverrides(recommendations, [up, down]).map(row => row.id), recommendations.map(row => row.id));
  assert.deepEqual(applyOverrides(recommendations, [{...up, adjacentId: 'gone'}]).map(row => row.id), recommendations.map(row => row.id));
  assert.equal(moveTarget(recommendations, 1, 'up'), -1);
  const low = recommendations.length - 1;
  const top = moveTarget(recommendations, low, 'top');
  const toTop = {patientId: recommendations[low].id, adjacentId: recommendations[top].id, direction: 'up'};
  const moved = applyOverrides(recommendations, [toTop]);
  const movedRank = moved.find(row => row.id === toTop.patientId).queueRank;
  assert.ok(recommendations[low].acuity >= 3);
  assert.equal(movedRank, recommendations.findLastIndex(row => row.acuity === 1) + 2);
  assert.ok(moved.filter(row => row.acuity === 1).every(row => row.queueRank < movedRank));
  assert.equal(moveTarget(moved, movedRank - 1, 'top'), -1);
  assert.equal(recommendations[0].acuity, 1);
  assert.ok(recommendations[1].acuity > 1);
  assert.equal(moveTarget(recommendations, 0, 'down'), -1);
  const demote = {patientId: recommendations[0].id, adjacentId: recommendations[1].id, direction: 'down'};
  assert.equal(applyOverrides(recommendations, [demote]).find(row => row.id === demote.patientId).queueRank, 1);
  assert.equal(moveTarget(recommendations, 1, 'down'), 2);
});

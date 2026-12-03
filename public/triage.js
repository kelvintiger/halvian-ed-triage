export const COVERAGE = ['Commercial', 'Medicare', 'Medicaid', 'Uninsured'];
export const ACUITY = ['', 'Immediate', 'High risk', 'Urgent', 'Less urgent', 'Nonurgent'];
export const COMPLAINTS = [
  { label: 'Severe breathing difficulty', cue: 'severe-breathing' },
  { label: 'Chest pain', cue: 'chest-pain' },
  { label: 'New weakness / speech changes', cue: 'neurologic' },
  { label: 'Shortness of breath', cue: 'breathing' },
  { label: 'Fever and chills', cue: '' },
  { label: 'Abdominal pain', cue: '' },
  { label: 'Vomiting and dizziness', cue: '' },
  { label: 'Head injury', cue: 'head-injury' },
  { label: 'Flank pain', cue: '' },
  { label: 'Wrist injury', cue: '' },
  { label: 'Ankle injury', cue: '' },
  { label: 'Headache', cue: '' },
  { label: 'Asthma symptoms', cue: 'breathing' },
  { label: 'Back pain', cue: '' },
  { label: 'Rash', cue: '' },
  { label: 'Sore throat', cue: '' },
  { label: 'Cough and congestion', cue: '' },
  { label: 'Medication refill', cue: '' },
  { label: 'Ear pain', cue: '' },
  { label: 'Minor cut', cue: '' },
  { label: 'Urinary discomfort', cue: '' },
  { label: 'Wound check', cue: '' },
  { label: 'Chest tightness', cue: 'chest-tightness' },
  { label: 'Ankle sprain', cue: '' }
];

const CUE_DETAILS = {
  'severe-breathing': [16, 'severe breathing difficulty'],
  'chest-pain': [12, 'reported chest pain'],
  'chest-tightness': [12, 'reported chest tightness'],
  neurologic: [16, 'new weakness or speech changes'],
  breathing: [8, 'reported breathing symptoms'],
  'head-injury': [7, 'reported head injury'],
  oxygen: [14, 'a low oxygen reading'],
  pressure: [13, 'a low blood pressure reading'],
  pulse: [7, 'an unusual pulse reading'],
  respiration: [7, 'an unusual breathing rate'],
  temperature: [5, 'an elevated temperature']
};
export const CUE_KEYS = Object.keys(CUE_DETAILS);
export const WAIT_LABELS = ['brief', 'building', 'extended', 'prolonged'];
export const WAIT_REASON = [
  'the short wait adds little priority',
  'the wait adds some priority',
  'the extended wait carries more weight among similar patients',
  'the prolonged wait carries greater weight among similar patients'
];

export const BASE_CLOCK = new Date(2026, 10, 24, 14, 32).getTime();
export const SURGE_MINUTES = 30;
const MINUTE = 60_000;
const cueList = new Intl.ListFormat('en-US', {type: 'conjunction'});
const demoRecords = {
  103: {displayId: 'PT-1042'},
  104: {displayId: 'PT-1047'},
  112: {displayId: 'PT-1051', pain: 4}
};

function fromSeed([id, name, age, complaint, acuity, insurance, wait, hr, sys, dia, spo2, rr, temp], time = BASE_CLOCK) {
  return {id: 'ED-' + id, name, age, complaint, acuity, insurance: COVERAGE[insurance],
    arrival: time - wait * MINUTE, vitals: {hr, sys, dia, spo2, rr, temp}, ...demoRecords[id]};
}

export const BASE_PATIENTS = [
  [101, 'Maya Brooks', 34, 0, 1, 0, 4, 128, 88, 58, 86, 33, 37.1],
  [102, 'Harold Bishop', 72, 2, 2, 1, 6, 97, 170, 98, 96, 22, 36.9],
  [103, 'Lena Ortiz', 57, 22, 2, 2, 9, 118, 103, 66, 93, 24, 36.8],
  [104, 'Amir Wallace', 63, 3, 3, 0, 11, 93, 116, 74, 97, 20, 37.3],
  [105, 'Parker Chen', 27, 12, 3, 2, 17, 116, 136, 87, 93, 25, 37.0],
  [106, 'Jordan Kim', 42, 5, 3, 0, 25, 101, 128, 76, 98, 18, 37.5],
  [107, 'Marion Lee', 79, 4, 3, 1, 30, 109, 108, 68, 96, 22, 38.8],
  [108, 'Avery Singh', 39, 7, 3, 2, 39, 85, 133, 82, 99, 18, 36.7],
  [109, 'Noah Bell', 23, 9, 4, 0, 41, 79, 124, 79, 99, 16, 36.6],
  [110, 'Ruth Daly', 69, 11, 3, 1, 44, 89, 148, 89, 98, 17, 36.9],
  [111, 'Sofia Reed', 45, 8, 3, 0, 48, 102, 139, 85, 99, 20, 37.0],
  [112, 'Nia Grant', 31, 23, 4, 0, 53, 83, 123, 76, 99, 16, 36.5],
  [113, 'Victor Shaw', 68, 13, 4, 1, 56, 90, 143, 87, 98, 18, 36.8],
  [114, 'Ari Patel', 18, 6, 3, 2, 58, 111, 115, 67, 99, 17, 37.6],
  [115, 'Camila Torres', 28, 14, 4, 0, 59, 82, 119, 74, 99, 16, 36.9],
  [116, 'Isaiah Morgan', 48, 5, 3, 3, 61, 105, 136, 81, 98, 20, 37.2],
  [117, 'Skye Bennett', 24, 15, 4, 2, 64, 92, 122, 78, 98, 17, 37.6],
  [118, 'Eleanor Scott', 75, 18, 4, 1, 66, 79, 139, 80, 98, 16, 37.0],
  [119, 'Robin Hayes', 38, 16, 4, 2, 68, 94, 129, 79, 97, 18, 37.8],
  [120, 'Drew Martin', 26, 19, 4, 2, 72, 78, 122, 73, 99, 16, 36.7],
  [121, 'June Pierce', 54, 20, 4, 0, 76, 84, 130, 82, 98, 16, 36.8],
  [122, 'Terry James', 67, 17, 5, 1, 81, 80, 138, 84, 98, 17, 36.5],
  [123, 'Emery Cruz', 22, 10, 4, 2, 82, 85, 119, 76, 99, 16, 36.7],
  [124, 'Remy Foster', 37, 21, 5, 0, 87, 77, 118, 75, 99, 16, 36.8],
  [125, 'Cameron Nash', 52, 13, 4, 2, 95, 93, 140, 83, 98, 17, 37.1],
  [126, 'Talia Owens', 29, 19, 4, 3, 105, 89, 121, 77, 99, 16, 36.7],
  [127, 'Quinn Collins', 33, 18, 4, 2, 119, 91, 126, 79, 99, 16, 37.2]
].map(row => fromSeed(row));

export const SURGE_PATIENTS = [
  [201, 'Ellis Baker', 59, 3, 2, 1, 5, 125, 101, 63, 90, 29, 37.7],
  [202, 'Jamie Alvarez', 36, 4, 3, 2, 8, 116, 116, 73, 96, 23, 39.2],
  [203, 'Riley Woods', 21, 12, 3, 0, 12, 118, 127, 77, 93, 26, 37.1],
  [204, 'Bailey Rivera', 41, 16, 4, 2, 18, 91, 119, 78, 97, 18, 37.9],
  [205, 'Alex West', 32, 15, 4, 3, 21, 88, 126, 81, 98, 17, 37.3],
  [206, 'Nora Kessler', 46, 0, 1, 0, 4, 134, 86, 54, 85, 34, 37.4]
].map(row => fromSeed(row, BASE_CLOCK + SURGE_MINUTES * MINUTE));

// ponytail: acuity 1 is roomed at once, so in surge an Immediate patient who was already
// waiting at the standard clock has been roomed and leaves the queue. Arrival times never change.
export function surgeQueue(patients) {
  return patients.filter(patient => patient.acuity !== 1 || patient.arrival > BASE_CLOCK);
}

// Synthetic encounters already seen by a provider. The clock controls which
// encounters enter and leave the four-hour dashboard window.
const COMPLETED_VISITS = [
  [0, -192, 31], [0, -153, 36], [0, -93, 42], [0, -30, 50], [0, 8, 39],
  [1, -187, 35], [1, -132, 44], [1, -89, 51], [1, -38, 58], [1, 13, 47],
  [2, -202, 33], [2, -137, 40], [2, -78, 46], [2, -29, 53], [2, 19, 43],
  [3, -185, 37], [3, -124, 44], [3, -76, 52], [3, -21, 66], [3, 25, 48]
].map(([coverage, seenOffset, elapsed]) => {
  const seen = BASE_CLOCK + seenOffset * MINUTE;
  return {insurance: COVERAGE[coverage], seen, arrival: seen - elapsed * MINUTE};
});

export function waitAt(arrival, clock) {
  return Math.max(0, Math.floor((clock - arrival) / MINUTE));
}

function scorePatient({id, arrival, acuity, complaint, vitals}, clock, surge) {
  const wait = waitAt(arrival, clock);
  const {hr, sys, spo2, rr, temp} = vitals;
  const cues = [
    COMPLAINTS[complaint].cue, spo2 < 94 && 'oxygen', sys < 95 && 'pressure',
    (hr > 115 || hr < 50) && 'pulse', (rr > 25 || rr < 10) && 'respiration',
    temp >= 38.5 && 'temperature'
  ].filter(Boolean).sort((a, b) => CUE_DETAILS[b][0] - CUE_DETAILS[a][0]).slice(0, 3);
  const risk = cues.reduce((sum, cue) => sum + CUE_DETAILS[cue][0], 0);
  const waitBoost = Math.min(surge ? 36 : 30, wait * (surge ? 0.32 : 0.25));
  const waitLevel = waitBoost < 6 ? 0 : waitBoost < 15 ? 1 : waitBoost < 23 ? 2 : 3;
  return {id, arrival, acuity, wait, score: (6 - acuity) * 40 + risk + waitBoost,
    factors: {acuity, cues, waitLevel}};
}

export function recommend(patients, clock, surge) {
  return patients.map(patient => scorePatient(patient, clock, surge))
    .sort((a, b) =>
      Number(b.acuity === 1) - Number(a.acuity === 1) ||
      b.score - a.score || a.arrival - b.arrival || a.id.localeCompare(b.id))
    .map((patient, index) => ({...patient, aiRank: index + 1}));
}

export function applyOverrides(recommendations, audit) {
  const order = [...recommendations];
  for (const {patientId, adjacentId, direction} of audit) {
    const from = order.findIndex(item => item.id === patientId);
    const to = order.findIndex(item => item.id === adjacentId);
    if (from < 0 || to < 0 || Math.sign(to - from) !== (direction === 'up' ? -1 : 1) || jumpsImmediate(order, from, to)) continue;
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
  }
  return order.map((patient, index) => ({...patient, queueRank: index + 1}));
}

// True when moving rows[from] to index `to` would rank a patient who is not acuity 1 above an
// acuity 1 patient: a non-acuity-1 patient passing one upward, or an acuity 1 patient passing others downward.
function jumpsImmediate(rows, from, to) {
  return to < from
    ? rows[from].acuity !== 1 && rows.slice(to, from).some(row => row.acuity === 1)
    : rows[from].acuity === 1 && rows.slice(from + 1, to + 1).some(row => row.acuity !== 1);
}

// Row index a manual move lands on, or -1 when the move is unavailable. No move ranks a patient
// who is not acuity 1 above an acuity 1 patient; top stops just below the last acuity 1 patient.
export function moveTarget(rows, index, move) {
  const target = move === 'down' ? index + 1 : move === 'up' ? index - 1
    : rows[index].acuity === 1 ? 0 : rows.findLastIndex(row => row.acuity === 1) + 1;
  const inRange = move === 'down' ? target < rows.length : target >= 0 && target < index;
  return inRange && !jumpsImmediate(rows, index, target) ? target : -1;
}

export function lwbs({acuity, wait}, surge) {
  if (acuity < 3 || wait < (surge ? 60 : 75)) return null;
  if (wait >= (surge ? 85 : 100)) {
    return {level: 'High', action: 'Check in now, offer a wait update, and ask the triage nurse to review any change in symptoms.'};
  }
  return {level: 'Watch', action: 'Offer a wait update and ask whether symptoms have changed.'};
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const center = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
}

function groupWaits(visits, waitForVisit) {
  const groups = COVERAGE.map(insurance => {
    const waits = visits.filter(visit => visit.insurance === insurance).map(waitForVisit);
    return {insurance, count: waits.length, median: median(waits)};
  });
  const baseline = groups[0].median;
  return groups.map(group => {
    const gap = group.median === null || baseline === null ? null : group.median - baseline;
    return {...group, gap, alert: gap !== null && gap > 10};
  });
}

export function fairness(patients, clock) {
  return groupWaits(patients, patient => waitAt(patient.arrival, clock));
}

export function rollingFairness(clock) {
  const windowStart = clock - 240 * MINUTE;
  const visits = COMPLETED_VISITS.filter(visit => visit.seen > windowStart && visit.seen <= clock);
  return groupWaits(visits, visit => waitAt(visit.arrival, visit.seen))
    .map(group => ({...group, watch: group.gap > 8 && !group.alert}));
}

export function cueLabel(key) {
  return CUE_DETAILS[key][1];
}

export function formatCues(keys) {
  return cueList.format(keys.map(cueLabel));
}

export function evidenceKey({acuity, cues, waitLevel}) {
  return [acuity, ...cues, waitLevel].join('/');
}

export function ruleExplanation({acuity, cues, waitLevel}) {
  const evidence = cues.length ? ' with ' + formatCues(cues) : '';
  if (acuity === 1) return 'The nurse assigned immediate acuity' + evidence + '. This acuity is prioritized ahead of all other tiers independent of wait.';
  return 'The nurse assigned ' + ACUITY[acuity].toLowerCase() + ' acuity' + evidence + '. In the ranking, ' + WAIT_REASON[waitLevel] + '.';
}

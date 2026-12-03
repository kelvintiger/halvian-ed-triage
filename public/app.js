import {
  ACUITY, BASE_CLOCK, BASE_PATIENTS, COMPLAINTS, COVERAGE, SURGE_MINUTES, SURGE_PATIENTS,
  WAIT_LABELS, applyOverrides, cueLabel, evidenceKey, fairness, lwbs, median, moveTarget, recommend, rollingFairness, ruleExplanation, surgeQueue
} from './triage.js';

const icons = {
  cross: '<path d="M8 3h8v5h5v8h-5v5H8v-5H3V8h5z"/><path d="M7 12h3l1.2-2.5 1.7 5 1-2.5H17"/>',
  shield: '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  activity: '<path d="M2 12h4l3-8 4 16 3-8h6"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="M9 12h6m-6 4h6"/>',
  flag: '<path d="M4 22V4m0 1c3-3 6-2 8 0s5 3 8 0v11c-3 3-6 2-8 0s-5-3-8 0"/>',
  alert: '<path d="M11 4 2 19h20L13 4a1.15 1.15 0 0 0-2 0Z"/><path d="M12 9v4m0 3h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  arrowRight: '<path d="m9 6 6 6-6 6"/>',
  up: '<path d="m5 12 7-7 7 7m-7-7v14"/>',
  down: '<path d="m5 12 7 7 7-7m-7 7V5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m14 5 5 5M4 20l4-.7 12-12a2 2 0 0 0-3.3-3.3l-12 12L4 20Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>'
};

const $ = id => document.getElementById(id);
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon);

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const clockLabel = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
const auditLabel = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit'});
const numberLabel = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
const displayNumber = n => n === null ? '—' : numberLabel.format(n);
const storageKey = 'halvian-ed-triage-v1';
const overrideReasons = [
  'Change on reassessment',
  'Observed respiratory distress',
  'New symptoms reported',
  'Updated vital signs',
  'Charge nurse clinical judgment',
  'Care team ready to assess',
  'Other'
];
const audit = new Map();
const resultByEvidence = new Map();
const queuedEvidence = new Map();
let state = readState();
let current;
let filter = 'all';
let fairnessView = 'current';
let activeId = '';
let model = {status: 'checking', ready: false};
let activeRequests = 0;
let toastTimer;
let retryTimer;

function readState() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (data && Array.isArray(data.arrivals) && Array.isArray(data.audit) && Number.isInteger(data.next)) return data;
  } catch {}
  return {surge: false, arrivals: [], audit: [], next: 301};
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    notify('Browser storage is unavailable. Changes will last for this page session.');
  }
}

function notify(message) {
  const toast = $('toast');
  clearTimeout(toastTimer);
  toast.replaceChildren();
  const symbol = document.createElement('span');
  symbol.innerHTML = icon('check');
  toast.append(symbol, document.createTextNode(message));
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4400);
}

function compute() {
  const clock = BASE_CLOCK + (state.surge ? SURGE_MINUTES * 60_000 : 0);
  const queued = [...BASE_PATIENTS, ...(state.surge ? SURGE_PATIENTS : []),
    ...state.arrivals.filter(patient => patient.arrival <= clock)];
  const patients = state.surge ? surgeQueue(queued) : queued;
  const patientsById = new Map(patients.map(p => [p.id, p]));
  audit.clear();
  for (const entry of state.audit) audit.set(entry.patientId, entry);
  const rows = applyOverrides(recommend(patients, clock, state.surge), state.audit)
    .map(row => ({...patientsById.get(row.id), ...row, lwbs: lwbs(row, state.surge), overridden: audit.has(row.id)}));
  return {clock, patients, rows, flags: rows.filter(row => row.lwbs).length};
}

function metric(label, number, suffix, context, tone = '') {
  return '<article class="metric ' + tone + '"><h2>' + label + '</h2><div class="metric-value">' +
    number + '<small>' + suffix + '</small></div><p>' + context + '</p></article>';
}

function renderSummary() {
  $('sim-clock').textContent = clockLabel.format(current.clock);
  $('surge').setAttribute('aria-checked', String(state.surge));
  $('surge-note').hidden = !state.surge;
  const highAcuity = current.rows.filter(row => row.acuity <= 2).length;
  const med = median(current.rows.map(row => row.wait));
  const highLwbs = current.rows.filter(row => row.lwbs?.level === 'High').length;
  $('metrics').innerHTML = [
    metric('In queue', current.rows.length, '', 'Waiting for a provider'),
    metric('Median wait', displayNumber(med), ' min', 'Since arrival'),
    metric('High acuity', highAcuity, '', 'Nurse-assigned levels 1–2', 'red'),
    metric('LWBS risk', current.flags, '', highLwbs + ' need a priority check-in', 'amber')
  ].join('');
  $('all-count').textContent = current.rows.length;
  $('flag-count').textContent = current.flags;
}

function acuityBadge(acuity) {
  return '<span class="acuity acuity-' + acuity + '" title="Acuity ' + acuity + ' · ' + ACUITY[acuity] + '">' +
    '<strong>' + acuity + '</strong><span>' + ACUITY[acuity] + '</span></span>';
}

function flagBadge(row) {
  if (row.lwbs) return '<span class="flag ' + row.lwbs.level.toLowerCase() + '" title="' + row.lwbs.level +
    ' LWBS risk">' + icon('flag') + '<span>' + row.lwbs.level + '</span></span>';
  if (row.acuity === 1) return '<span class="flag high" title="Immediate">' + icon('alert') + '<span>Immediate</span></span>';
  return '<span class="muted" aria-label="No active flags">—</span>';
}

function renderRows() {
  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const query = fold($('search').value.trim());
  const rows = current.rows.filter(row => (filter === 'all' || row.lwbs) &&
    [row.name, row.id, row.displayId ?? '', COMPLAINTS[row.complaint].label, lang === 'es' ? ES[COMPLAINTS[row.complaint].label] : '']
      .some(value => fold(value).includes(query)));
  $('queue-body').innerHTML = rows.map(row => '<tr data-patient="' + escape(row.id) + '" class="' +
    (row.acuity === 1 ? 'immediate-row ' : '') + (row.id === activeId ? 'is-selected' : '') + '">' +
    '<td><span class="rank">' + row.queueRank + '</span></td>' +
    '<td><button type="button" class="patient-button" aria-haspopup="dialog" aria-controls="patient-dialog" data-open="' + escape(row.id) + '">' + escape(row.name) +
      (row.overridden ? '<span class="edit-mark" title="Nurse override">' + icon('edit') + '</span>' : '') +
      '</button><small class="row-meta">' + escape(row.displayId ?? row.id) + '<span class="row-age"> · ' + row.age + ' yr</span><span class="row-arrival"> · ' + clockLabel.format(row.arrival) + '</span>' +
      '</small><small class="mobile-complaint">' + escape(COMPLAINTS[row.complaint].label) + '</small></td>' +
    '<td class="complaint-col">' + escape(COMPLAINTS[row.complaint].label) + '</td>' +
    '<td>' + acuityBadge(row.acuity) + '</td><td><span class="wait' + (row.lwbs ? ' long-wait' : '') + '">' + row.wait + '</span><small class="wait-unit"> min</small></td>' +
    '<td>' + flagBadge(row) + '</td><td class="row-arrow">' + icon('arrowRight') + '</td></tr>').join('') ||
    '<tr><td colspan="7"><div class="empty-table">No patients match the current filters.</div></td></tr>';
  $('queue-footer').textContent = 'Showing ' + rows.length + ' of ' + current.rows.length + ' patients · Wait measured from arrival';
}

function renderFairness() {
  const rolling = fairnessView === 'rolling';
  const groups = rolling ? rollingFairness(current.clock) : fairness(current.patients, current.clock);
  const alerts = groups.filter(group => group.alert);
  const watch = groups.filter(group => group.watch);
  const max = Math.max(90, ...groups.map(group => group.median ?? 0));
  const alertStyle = alerts.length ? 'has-gap' : watch.length ? 'has-watch' : 'within-gap';
  const alertHeadline = alerts.length
    ? alerts.length + ' ' + (alerts.length === 1 ? 'gap exceeds' : 'gaps exceed') + ' 10 min'
    : watch.length ? watch.map(group => group.insurance + ' +' + displayNumber(group.gap) + ' min').join(' · ')
      : 'Within the 10-minute threshold';
  $('fairness').innerHTML = '<div class="filters fairness-filters" role="group" aria-label="Fairness time window">' +
    '<button type="button" data-fairness="current" aria-pressed="' + !rolling + '">Current queue</button>' +
    '<button type="button" data-fairness="rolling" aria-pressed="' + rolling + '">Rolling 4h</button></div>' +
    '<p class="fairness-window">' + (rolling ? 'Door-to-provider time · Last four hours' : 'Time since arrival · Patients in queue') + '</p>' +
    '<div class="equity-alert ' + alertStyle + '">' +
    icon(alerts.length || watch.length ? 'alert' : 'check') + '<div><strong>' + alertHeadline +
    '</strong><span>' + (watch.length && !alerts.length ? 'Advisory above 8 min · Commercial comparison' : 'Compared with Commercial wait') + '</span></div></div>' +
    '<table class="group-table"><thead><tr><th scope="col">Coverage group</th><th scope="col">Median</th><th scope="col">Gap</th></tr></thead><tbody>' +
    groups.map(group => '<tr><th scope="row"><div>' + group.insurance + '<small>n=' + group.count +
      '</small></div><progress aria-label="' + group.insurance + ' median wait in minutes" value="' +
      (group.median ?? 0) + '" max="' + max + '" class="' + (group.alert ? 'gap' : group.watch ? 'watch' : '') + '"></progress></th>' +
      '<td>' + displayNumber(group.median) + (group.median === null ? '' : '<small> min</small>') + '</td><td>' +
      (group.insurance === 'Commercial' ? '<span class="baseline">Baseline</span>' :
        '<strong class="gap-value' + (group.alert ? ' gap-red' : group.watch ? ' gap-amber' : '') + '">' + (group.gap > 0 ? '+' : '') +
        displayNumber(group.gap) + (group.gap === null ? '' : ' min') + '</strong>') + '</td></tr>').join('') +
    '</tbody></table><p class="fairness-note">' + icon('shield') +
    '<span>Coverage is used only for fairness monitoring. ' + (rolling
      ? 'Includes patients first seen by a provider in the selected window.'
      : 'Current waits reflect case mix and small cohorts.') + '</span></p>';
}

function auditEntry(entry) {
  return '<li class="audit-entry"><div class="audit-entry-head"><strong>' + escape(entry.name) +
    '</strong><span>' + icon(entry.direction) + '#' + entry.from + ' → #' + entry.to + '</span></div>' +
    '<p>' + escape(entry.reason) + (entry.note ? ' · ' + escape(entry.note) : '') + '</p><time datetime="' + escape(entry.timestamp) + '">' +
    auditLabel.format(new Date(entry.timestamp)) + ' · ' + (entry.surge ? 'Surge' : 'Standard') + '</time></li>';
}

function renderAudit() {
  const modified = current.rows.filter(row => row.overridden).length;
  const rate = current.rows.length ? 100 * modified / current.rows.length : 0;
  const entries = [...state.audit].reverse();
  $('audit').innerHTML = '<div class="override-summary"><div><strong>' + displayNumber(rate) +
    '<small>%</small></strong><span>override rate</span></div><p>' + modified + ' of ' + current.rows.length +
    ' patients moved</p></div>' + (entries.length ?
      '<ol class="audit-list">' + entries.slice(0, 2).map(auditEntry).join('') + '</ol>' :
      '<div class="empty-audit">' + icon('clipboard') + '<span>No overrides recorded yet.</span></div>') +
    '<button type="button" class="text-btn audit-link" id="open-audit">View full log ' + icon('arrowRight') + '</button>';
}

function update() {
  current = compute();
  renderSummary();
  renderRows();
  renderFairness();
  renderAudit();
  requestQueueExplanations();
}

function modelDisplay() {
  const stateLabels = {checking: 'Checking model', available: 'Local model ready', offline: 'Rule-based mode', web: 'Web demo: no local LLM'};
  const badge = $('model-state');
  badge.className = 'model-state ' + model.status;
  const dot = document.createElement('i');
  dot.setAttribute('aria-hidden', 'true');
  badge.replaceChildren(dot, stateLabels[model.status]);
  refreshReasoning();
}

// ponytail: hosted copy is static, so skip the model API off loopback
const WEB_DEMO = !['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

async function checkModel() {
  if (WEB_DEMO) {
    model = {ready: false, status: 'web'};
    return modelDisplay();
  }
  try {
    const response = await fetch('/api/model', {signal: AbortSignal.timeout(3000)});
    const provider = await response.json();
    model = {ready: provider.ready, status: provider.ready ? 'available' : 'offline'};
  } catch {
    model = {ready: false, status: 'offline'};
  }
  modelDisplay();
  requestQueueExplanations();
}

function requestQueueExplanations() {
  if (!current || !model.ready) return;
  const ordered = [...current.rows].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId));
  for (const row of ordered) {
    const key = evidenceKey(row.factors);
    if (!resultByEvidence.has(key) && !queuedEvidence.has(key)) queuedEvidence.set(key, row.factors);
  }
  const selected = ordered[0];
  if (selected?.id === activeId) {
    const key = evidenceKey(selected.factors);
    if (queuedEvidence.has(key)) {
      queuedEvidence.delete(key);
      const waiting = [...queuedEvidence];
      queuedEvidence.clear();
      queuedEvidence.set(key, selected.factors);
      for (const [otherKey, factors] of waiting) queuedEvidence.set(otherKey, factors);
    }
  }
  drainExplanations();
}

function drainExplanations() {
  if (!model.ready || retryTimer) return;
  while (activeRequests < 2 && queuedEvidence.size) {
    const [key, factors] = queuedEvidence.entries().next().value;
    queuedEvidence.delete(key);
    resultByEvidence.set(key, {source: 'pending'});
    activeRequests += 1;
    void getExplanation(key, factors);
  }
}

async function getExplanation(key, factors) {
  try {
    const response = await fetch('/api/explanation', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(factors), signal: AbortSignal.timeout(23500)
    });
    if (response.status === 429) {
      resultByEvidence.delete(key);
      queuedEvidence.set(key, factors);
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { retryTimer = null; drainExplanations(); }, 3000);
    } else if (response.ok) {
      resultByEvidence.set(key, await response.json());
    } else {
      resultByEvidence.delete(key);
      model = {ready: false, status: 'offline'};
      modelDisplay();
    }
  } catch {
    resultByEvidence.delete(key);
    model = {ready: false, status: 'offline'};
    modelDisplay();
  } finally {
    activeRequests -= 1;
    refreshReasoning();
    drainExplanations();
  }
}

function refreshReasoning() {
  const status = $('rationale-source');
  const text = $('rationale-text');
  const row = current?.rows.find(item => item.id === activeId);
  if (!row || !status || !text) return;
  const result = resultByEvidence.get(evidenceKey(row.factors));
  const isModel = result?.source === 'llm';
  const pending = model.ready && (!result || result.source === 'pending');
  const sourceLabel = isModel ? 'Generated by ' + result.model : pending ? 'Rule explanation (model generating)' : 'Rule explanation';
  const content = result?.text ?? ruleExplanation(row.factors);
  if (status.textContent !== sourceLabel) status.textContent = sourceLabel;
  status.classList.toggle('is-model', isModel);
  if (text.textContent !== content) text.textContent = content;
}

function vital(label, value, unit, isCue = false) {
  return '<div class="detail-vital' + (isCue ? ' vital-cue' : '') + '"><span>' + label + '</span><strong>' +
    value + '</strong><small>' + unit + '</small>' +
    (isCue ? '<span class="vital-signal">' + icon('activity') + '<span class="sr-only">Ranking factor</span></span>' : '') + '</div>';
}

function showPatient(id) {
  const row = current.rows.find(item => item.id === id);
  if (!row) return;
  activeId = id;
  for (const item of $('queue-body').querySelectorAll('[data-patient]')) {
    item.classList.toggle('is-selected', item.dataset.patient === id);
  }
  const {vitals: v, factors} = row;
  const recent = audit.get(id);
  const index = row.queueRank - 1;
  const top = moveTarget(current.rows, index, 'top');
  const arrows = '<div class="move-controls"><button type="button" class="btn" data-move="up"' +
    (moveTarget(current.rows, index, 'up') < 0 ? ' disabled' : '') + '>' + icon('up') + 'Move up</button><button type="button" class="btn" data-move="down"' +
    (moveTarget(current.rows, index, 'down') < 0 ? ' disabled' : '') + '>' + icon('down') + 'Move down</button>' +
    (top >= 0 && top < index - 1 ? '<button type="button" class="btn" data-move="top">' + icon('up') + 'Move to top</button>' : '') + '</div>';
  $('patient-content').innerHTML = '<header class="dialog-header"><div><p class="record-id">' + escape(row.displayId ?? row.id) +
    '<span> · Synthetic record</span></p><h2 id="patient-title">' + escape(row.name) + '</h2><p>' + row.age + ' years · Arrived ' + clockLabel.format(row.arrival) +
    '</p></div><button type="button" class="icon-btn" data-close aria-label="Close patient details">' + icon('close') +
    '</button></header><div class="detail-body"><div class="detail-summary"><div><span>Chief complaint</span><strong>' +
    escape(COMPLAINTS[row.complaint].label) + '</strong>' + (row.pain === undefined ? '' : '<small>Pain score ' + row.pain + '/10</small>') +
    '</div><div><span>Nurse-assigned acuity</span>' + acuityBadge(row.acuity) +
    '</div><div><span>Current wait</span><strong>' + row.wait + ' min</strong></div></div>' +
    '<section class="detail-section"><div class="detail-section-head"><h3>Recorded vitals</h3><span>At intake</span></div><div class="vital-grid">' +
    vital('Heart rate', v.hr, 'bpm', factors.cues.includes('pulse')) + vital('Blood pressure', v.sys + '/' + v.dia, 'mmHg', factors.cues.includes('pressure')) +
    vital('Oxygen sat.', v.spo2, '%', factors.cues.includes('oxygen')) + vital('Resp. rate', v.rr, '/ min', factors.cues.includes('respiration')) +
    vital('Temperature', Number(v.temp).toFixed(1), '°C', factors.cues.includes('temperature')) + '</div></section>' +
    '<section class="rationale"><div class="rationale-head"><div><h3>Recommended rank</h3><p id="rationale-source"></p></div>' +
    '<strong class="recommendation-position">#' + row.aiRank + '</strong></div>' +
    '<p id="rationale-text" aria-live="polite"></p><ul class="reason-facts">' + [
      'Acuity ' + row.acuity, ...factors.cues.map(cueLabel), row.acuity === 1 ? 'Acuity 1 protected in recommendation' : WAIT_LABELS[factors.waitLevel] + ' wait contribution'
    ].map(fact => '<li>' + escape(fact) + '</li>').join('') + '</ul>' +
    '<p class="rank-method">Clinical rules set the recommended rank from acuity, recorded cues, and wait.</p></section>' +
    (row.lwbs ? '<section class="lwbs-detail"><span class="heading-icon">' + icon('flag') + '</span><div><h3>' +
      row.lwbs.level + ' LWBS risk</h3><p>' + row.lwbs.action + '</p></div></section>' : '') +
    (row.acuity >= 4 && !factors.cues.length && !row.lwbs ? '<section class="pathway-detail"><h3>Fast-track review</h3>' +
      '<p>Ask the charge nurse to confirm fast-track eligibility and room availability.</p></section>' : '') +
    '<section class="detail-section move-section"><div class="detail-section-head"><h3>Charge nurse override</h3><span>Current position #' +
    row.queueRank + '</span></div>' + (recent ? '<p class="recent-override">' + icon('edit') + ' Last reason: ' + escape(recent.reason) + '</p>' : '') +
    arrows + '<form id="override-form" novalidate hidden><label for="override-reason" id="override-label">Override reason</label>' +
    '<select id="override-reason" required><option value="">Select a reason</option>' +
    options(overrideReasons.map(reason => [reason, reason])) + '</select>' +
    '<label for="override-note" id="override-note-label">Note (optional)</label>' +
    '<textarea id="override-note" rows="2" maxlength="250" placeholder="Add a brief synthetic detail"></textarea>' +
    '<p class="form-error" id="override-error" role="alert" hidden></p>' +
    '<div class="dialog-actions"><button class="btn" type="button" data-cancel-move>Cancel</button><button class="btn primary" type="submit">Save override</button></div></form></section>' +
    '<div class="coverage-detail"><span>Coverage group for fairness monitoring</span><strong>' + escape(row.insurance) + '</strong></div></div>';
  const dialog = $('patient-dialog');
  dialog.setAttribute('aria-labelledby', 'patient-title');
  if (!dialog.open) dialog.showModal();
  refreshReasoning();
  requestQueueExplanations();
}

function prepareMove(direction) {
  const form = $('override-form');
  form.reset();
  form.hidden = false;
  form.dataset.direction = direction;
  $('override-label').textContent = 'Reason for moving ' + (direction === 'top' ? 'to top' : direction) + ' (required)';
  updateOverrideNote();
  $('override-error').hidden = true;
  $('override-reason').focus();
}

function updateOverrideNote() {
  const other = $('override-reason').value === 'Other';
  $('override-note-label').textContent = other ? 'Describe the reason (required)' : 'Note (optional)';
  $('override-note').required = other;
}

function saveOverride(event) {
  event.preventDefault();
  const row = current.rows.find(item => item.id === activeId);
  const move = event.target.dataset.direction;
  if (!row || !['up', 'down', 'top'].includes(move)) return;
  const direction = move === 'down' ? 'down' : 'up';
  const target = current.rows[moveTarget(current.rows, row.queueRank - 1, move)];
  if (!target || target.id === row.id) return;
  const reason = $('override-reason').value;
  const note = $('override-note').value.trim();
  if (!overrideReasons.includes(reason) || (reason === 'Other' && !note)) {
    const error = $('override-error');
    error.textContent = reason === 'Other' ? 'Describe the reason for this override.' : 'Select a reason before saving.';
    error.hidden = false;
    $(reason === 'Other' ? 'override-note' : 'override-reason').focus();
    return;
  }
  state.audit.push({
    name: row.name, patientId: row.id, adjacentId: target.id, direction, from: row.queueRank, to: target.queueRank,
    reason, note, timestamp: new Date().toISOString(), surge: state.surge
  });
  save();
  update();
  showPatient(row.id);
  $('patient-dialog').querySelector('[data-close]').focus();
  notify(row.name + ' moved to position ' + target.queueRank + '. Override logged.');
}

function options(items) {
  return items.map(([value, label]) => '<option value="' + value + '">' + escape(label) + '</option>').join('');
}

$('arrival-complaint').innerHTML = options(COMPLAINTS.map((item, index) => [index, item.label]));
$('arrival-acuity').innerHTML = options(ACUITY.slice(1).map((label, index) => [index + 1, (index + 1) + ' · ' + label]));
$('arrival-insurance').innerHTML = options(COVERAGE.map(label => [label, label]));

$('arrival-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.target);
  const getNumber = key => Number(data.get(key));
  const vitals = {hr: getNumber('hr'), sys: getNumber('sys'), dia: getNumber('dia'),
    spo2: getNumber('spo2'), rr: getNumber('rr'), temp: getNumber('temp')};
  if (vitals.dia >= vitals.sys) {
    const error = $('arrival-error');
    error.textContent = 'Enter a diastolic pressure below the systolic pressure.';
    error.hidden = false;
    event.target.elements.dia.focus();
    return;
  }
  const next = state.next++;
  const first = ['Morgan', 'Jules', 'Casey', 'Reese', 'Sam', 'Kendall', 'Sage', 'Cory'];
  const last = ['Adler', 'Lin', 'Mills', 'Burke', 'Wells', 'Ng', 'Boyd', 'Cross'];
  const name = first[(next - 301) % first.length] + ' ' + last[Math.floor((next - 301) / first.length) % last.length];
  const record = {id: 'ED-' + next, name, age: getNumber('age'), complaint: getNumber('complaint'),
    acuity: getNumber('acuity'), insurance: data.get('insurance'), arrival: current.clock, vitals};
  state.arrivals.push(record);
  save();
  $('arrival-dialog').close();
  setFilter('all');
  $('search').value = '';
  update();
  showPatient(record.id);
  notify(name + ' added to the queue.');
});

$('new-arrival').addEventListener('click', () => {
  $('arrival-form').reset();
  $('arrival-complaint').value = '1';
  $('arrival-acuity').value = '2';
  $('arrival-error').hidden = true;
  $('arrival-dialog').showModal();
});

$('surge').addEventListener('click', () => {
  state.surge = !state.surge;
  save();
  update();
  notify(state.surge ? 'Surge activated. Six patients added and one Immediate patient roomed.' : 'Standard scenario restored.');
});

$('queue-body').addEventListener('click', event => {
  const row = event.target.closest('tr[data-patient]');
  if (row) showPatient(row.dataset.patient);
});

function setFilter(value) {
  filter = value;
  for (const button of document.querySelectorAll('[data-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === value));
  }
  renderRows();
}
for (const button of document.querySelectorAll('[data-filter]')) {
  button.addEventListener('click', () => setFilter(button.dataset.filter));
}
$('search').addEventListener('input', renderRows);
$('fairness').addEventListener('click', event => {
  const button = event.target.closest('[data-fairness]');
  if (!button || button.dataset.fairness === fairnessView) return;
  fairnessView = button.dataset.fairness;
  renderFairness();
  $('fairness').querySelector('[data-fairness="' + fairnessView + '"]').focus({preventScroll: true});
});

$('patient-dialog').addEventListener('click', event => {
  const move = event.target.closest('[data-move]');
  if (move) prepareMove(move.dataset.move);
  if (event.target.closest('[data-cancel-move]')) {
    $('override-form').hidden = true;
    $('patient-dialog').querySelector('[data-move]:not(:disabled)')?.focus();
  }
});
$('patient-dialog').addEventListener('submit', saveOverride);
$('patient-dialog').addEventListener('change', event => {
  if (event.target.id === 'override-reason') {
    updateOverrideNote();
    $('override-error').hidden = true;
  }
});
$('patient-dialog').addEventListener('close', () => {
  const selected = $('queue-body').querySelector('.is-selected');
  const button = selected?.querySelector('[data-open]');
  selected?.classList.remove('is-selected');
  button?.focus();
  activeId = '';
});

$('audit').addEventListener('click', event => {
  if (!event.target.closest('#open-audit')) return;
  $('audit-history').innerHTML = state.audit.length ? '<ol class="audit-list">' +
    [...state.audit].reverse().map(auditEntry).join('') + '</ol>' :
    '<p class="dialog-intro">No queue overrides have been recorded.</p>';
  $('audit-dialog').showModal();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) dialog.close();
  });
}

// Theme toggle, Spanish interface text, demo reset and the "/" search shortcut.
// ponytail: Spanish swaps exact interface strings after each render. Patient names, IDs and
// the local model's explanation stay in English. Move to keyed strings if the app ships Spanish.

const ES = {
  'ED triage queue': 'Cola de triaje de urgencias',
  'Medical Center': 'Centro Médico',
  'Synthetic data': 'Datos sintéticos',
  'Simulation clock': 'Reloj de simulación',
  'Decision support only. Triage nurse is accountable for final acuity.': 'Solo apoyo a la decisión. La enfermera de triaje es responsable de la agudeza final.',
  'In queue': 'En cola',
  'Median wait': 'Espera mediana',
  'High acuity': 'Agudeza alta',
  'LWBS risk': 'Riesgo de abandono',
  'Waiting for a provider': 'Esperando a un proveedor',
  'Since arrival': 'Desde la llegada',
  'Nurse-assigned levels 1–2': 'Niveles 1–2 asignados por enfermería',
  'Surge mode': 'Modo de saturación',
  'Add arrival': 'Agregar llegada',
  'Surge active. The simulation added 6 arrivals, roomed 1 Immediate patient, and advanced 30 minutes.': 'Saturación activa. La simulación agregó 6 llegadas, asignó sala a 1 paciente inmediato y avanzó 30 minutos.',
  'Surge activated. Six patients added and one Immediate patient roomed.': 'Saturación activada. Se agregaron seis pacientes y se asignó sala a un paciente inmediato.',
  'Skip to patient queue': 'Ir a la cola de pacientes',
  'Within the 10-minute threshold': 'Dentro del umbral de 10 minutos',
  'Close patient details': 'Cerrar detalles del paciente',
  'Close arrival form': 'Cerrar formulario de llegada',
  'Close override history': 'Cerrar historial de cambios',
  'Standard scenario restored.': 'Escenario estándar restablecido.',
  'Patient queue': 'Cola de pacientes',
  'Checking model': 'Verificando modelo',
  'Local model ready': 'Modelo local listo',
  'Rule-based mode': 'Modo basado en reglas',
  'Web demo: no local LLM': 'Demo web: sin modelo local',
  'All patients': 'Todos los pacientes',
  'Rank': 'Orden',
  'Patient': 'Paciente',
  'Chief complaint': 'Motivo de consulta',
  'Acuity': 'Agudeza',
  'Wait': 'Espera',
  'Flags': 'Alertas',
  'min': 'min',
  'Immediate': 'Inmediato',
  'High risk': 'Alto riesgo',
  'Urgent': 'Urgente',
  'Less urgent': 'Menos urgente',
  'Nonurgent': 'No urgente',
  'High': 'Alto',
  'Watch': 'Vigilar',
  'Fairness monitor': 'Monitor de equidad',
  'Median wait by coverage': 'Espera mediana por cobertura',
  'Current queue': 'Cola actual',
  'Rolling 4h': 'Últimas 4 h',
  'Time since arrival · Patients in queue': 'Tiempo desde la llegada · Pacientes en cola',
  'Door-to-provider time · Last four hours': 'Tiempo hasta el proveedor · Últimas cuatro horas',
  'Advisory above 8 min · Commercial comparison': 'Aviso por encima de 8 min · Comparado con seguro comercial',
  'Compared with Commercial wait': 'Comparado con la espera del seguro comercial',
  'Coverage group': 'Grupo de cobertura',
  'Median': 'Mediana',
  'Gap': 'Brecha',
  'Baseline': 'Referencia',
  'Commercial': 'Comercial',
  'Medicaid': 'Medicaid',
  'Medicare': 'Medicare',
  'Uninsured': 'Sin seguro',
  'Override log': 'Registro de cambios',
  'Override history': 'Historial de cambios',
  'override rate': 'tasa de cambios',
  'No overrides recorded yet.': 'Aún no hay cambios registrados.',
  'View full log': 'Ver registro completo',
  'Halvian Medical Center': 'Centro Médico Halvian',
  'All patient records are fictional.': 'Todos los registros de pacientes son ficticios.',
  'Search patient name, ID, or complaint': 'Buscar nombre, ID o motivo',
  'Search queue': 'Buscar en la cola',
  'Recorded vitals': 'Signos vitales registrados',
  'Recorded vital signs': 'Signos vitales registrados',
  'At intake': 'Al ingreso',
  'Heart rate': 'Frecuencia cardiaca',
  'Blood pressure': 'Presión arterial',
  'Oxygen sat.': 'Sat. de oxígeno',
  'Resp. rate': 'Frec. respiratoria',
  'Temperature': 'Temperatura',
  'Nurse-assigned acuity': 'Agudeza asignada por enfermería',
  'Current wait': 'Espera actual',
  'Recommended rank': 'Orden recomendado',
  'Charge nurse override': 'Cambio de la enfermera jefe',
  'Move up': 'Subir',
  'Move down': 'Bajar',
  'Move to top': 'Mover al primer lugar',
  'Save override': 'Guardar cambio',
  'Cancel': 'Cancelar',
  'Observed respiratory distress': 'Dificultad respiratoria observada',
  'Change on reassessment': 'Cambio en la reevaluación',
  'New symptoms reported': 'Nuevos síntomas reportados',
  'Updated vital signs': 'Signos vitales actualizados',
  'Charge nurse clinical judgment': 'Criterio clínico de la enfermera jefe',
  'Other': 'Otro',
  'Note (optional)': 'Nota (opcional)',
  'Coverage group for fairness monitoring': 'Grupo de cobertura para el monitor de equidad',
  'Rule explanation': 'Explicación por reglas',
  'Add synthetic arrival': 'Agregar llegada sintética',
  'Add to queue': 'Agregar a la cola',
  'Age in years': 'Edad en años',
  'Insurance group': 'Grupo de seguro',
  'Patient details': 'Detalles del paciente',
  'Abdominal pain': 'Dolor abdominal',
  'Ankle injury': 'Lesión de tobillo',
  'Ankle sprain': 'Esguince de tobillo',
  'Asthma symptoms': 'Síntomas de asma',
  'Back pain': 'Dolor de espalda',
  'Chest pain': 'Dolor de pecho',
  'Chest tightness': 'Opresión en el pecho',
  'Cough and congestion': 'Tos y congestión',
  'Ear pain': 'Dolor de oído',
  'Fever and chills': 'Fiebre y escalofríos',
  'Flank pain': 'Dolor de costado',
  'Head injury': 'Lesión en la cabeza',
  'Headache': 'Dolor de cabeza',
  'Medication refill': 'Resurtido de medicamento',
  'Minor cut': 'Cortada menor',
  'New weakness / speech changes': 'Debilidad nueva / cambios en el habla',
  'Rash': 'Sarpullido',
  'Severe breathing difficulty': 'Dificultad respiratoria grave',
  'Shortness of breath': 'Falta de aire',
  'Sore throat': 'Dolor de garganta',
  'Urinary discomfort': 'Molestia urinaria',
  'Vomiting and dizziness': 'Vómito y mareo',
  'Wound check': 'Revisión de herida',
  'Wrist injury': 'Lesión de muñeca',
  'Coverage is used only for fairness monitoring. Current waits reflect case mix and small cohorts.': 'La cobertura se usa solo para el monitor de equidad. Las esperas actuales reflejan la mezcla de casos y cohortes pequeñas.',
  'Coverage is used only for fairness monitoring. Includes patients first seen by a provider in the selected window.': 'La cobertura se usa solo para el monitor de equidad. Incluye pacientes vistos por primera vez por un proveedor en el periodo seleccionado.',
  'Synthetic record': 'Registro sintético',
  'Clinical rules set the recommended rank from acuity, recorded cues, and wait.': 'Las reglas clínicas fijan el orden recomendado según agudeza, señales registradas y espera.',
  'Reset demo': 'Reiniciar demo',
  'Dark': 'Oscuro',
  'Light': 'Claro',
  '· Synthetic record': '· Registro sintético',
  'No patients match the current filters.': 'Ningún paciente coincide con los filtros actuales.',
  'Override reason': 'Motivo del cambio',
  'Select a reason': 'Seleccione un motivo',
  'Describe the reason (required)': 'Describa el motivo (obligatorio)',
  'Add a brief synthetic detail': 'Agregue un breve detalle sintético',
  'Describe the reason for this override.': 'Describa el motivo de este cambio.',
  'Select a reason before saving.': 'Seleccione un motivo antes de guardar.',
  'Care team ready to assess': 'Equipo de atención listo para evaluar',
  'Acuity 1 protected in recommendation': 'Agudeza 1 protegida en la recomendación',
  'severe breathing difficulty': 'dificultad respiratoria grave',
  'reported chest pain': 'dolor de pecho reportado',
  'reported chest tightness': 'opresión en el pecho reportada',
  'new weakness or speech changes': 'debilidad nueva o cambios en el habla',
  'reported breathing symptoms': 'síntomas respiratorios reportados',
  'reported head injury': 'lesión en la cabeza reportada',
  'a low oxygen reading': 'oxigenación baja',
  'a low blood pressure reading': 'presión arterial baja',
  'an unusual pulse reading': 'pulso inusual',
  'an unusual breathing rate': 'frecuencia respiratoria inusual',
  'an elevated temperature': 'temperatura elevada',
  'brief wait contribution': 'aporte de espera breve',
  'building wait contribution': 'aporte de espera creciente',
  'extended wait contribution': 'aporte de espera extendida',
  'prolonged wait contribution': 'aporte de espera prolongada',
  'High LWBS risk': 'Riesgo alto de abandono',
  'Watch LWBS risk': 'Vigilar riesgo de abandono',
  'Check in now, offer a wait update, and ask the triage nurse to review any change in symptoms.': 'Visite al paciente ahora, informe el tiempo de espera y pida a la enfermera de triaje que revise cualquier cambio en los síntomas.',
  'Offer a wait update and ask whether symptoms have changed.': 'Informe el tiempo de espera y pregunte si los síntomas han cambiado.',
  'Fast-track review': 'Revisión para vía rápida',
  'Ask the charge nurse to confirm fast-track eligibility and room availability.': 'Pida a la enfermera jefe que confirme si califica para la vía rápida y si hay sala disponible.',
  'Choose a demo complaint and enter fictional observations. The dashboard assigns a synthetic patient name and uses the simulation clock for arrival time.': 'Elija un motivo de demostración e ingrese observaciones ficticias. El tablero asigna un nombre sintético y usa el reloj de simulación como hora de llegada.',
  'Systolic BP': 'Presión sistólica',
  'Diastolic BP': 'Presión diastólica',
  'Oxygen saturation': 'Saturación de oxígeno',
  'Enter a diastolic pressure below the systolic pressure.': 'Ingrese una presión diastólica menor que la sistólica.',
  'Browser storage is unavailable. Changes will last for this page session.': 'El almacenamiento del navegador no está disponible. Los cambios durarán solo en esta sesión.',
  'Rule explanation (model generating)': 'Explicación por reglas (el modelo está generando)',
  'No queue overrides have been recorded.': 'No se han registrado cambios en la cola.'
};
const PATTERNS = [
  [/^(\d+) need a priority check-in$/, '$1 necesitan revisión prioritaria'],
  [/^Showing (\d+) of (\d+) patients · Wait measured from arrival$/, 'Mostrando $1 de $2 pacientes · Espera desde la llegada'],
  [/^(\d+) of (\d+) patients moved$/, '$1 de $2 pacientes movidos'],
  [/^1 gap exceeds 10 min$/, '1 brecha supera 10 min'],
  [/^(\d+) gaps exceed 10 min$/, '$1 brechas superan 10 min'],
  [/^((Commercial|Medicare|Medicaid|Uninsured) \+[\d.]+ min( · |$))+$/, all => all.replace(/Commercial|Uninsured/g, group => ES[group])],
  [/^(.+) · (Standard|Surge)$/, (_, time, mode) => time + ' · ' + (mode === 'Surge' ? 'Saturación' : 'Estándar')],
  [/^Current position #(\d+)$/, 'Posición actual #$1'],
  [/^(\d+) years · Arrived (.+)$/, '$1 años · Llegó $2'],
  [/^· (\d+) yr$/, '· $1 años'],
  [/^Acuity (\d)$/, 'Agudeza $1'],
  [/^(\d) · (.+)$/, (_, n, label) => n + ' · ' + (ES[label] ?? label)],
  [/^Reason for moving (up|down|to top) \(required\)$/, (_, way) => 'Motivo para ' + {up: 'subir', down: 'bajar', 'to top': 'mover al primer lugar'}[way] + ' (obligatorio)'],
  [/^Last reason: (.+)$/, (_, reason) => 'Último motivo: ' + (ES[reason] ?? reason)],
  [/^Pain score (\d+)\/10$/, 'Dolor $1/10'],
  [/^Generated by (.+)$/, 'Generado por $1'],
  [/^(.+) moved to position (\d+)\. Override logged\.$/, '$1: nueva posición $2. Cambio registrado.'],
  [/^(.+) added to the queue\.$/, '$1: agregado a la cola.']
];

const root = document.documentElement;
const saved = key => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
let lang = saved('halvian-lang') === 'es' ? 'es' : 'en';
const original = new WeakMap();

function toSpanish(text) {
  const t = text.trim();
  if (!t) return null;
  if (ES[t]) return text.replace(t, ES[t]);
  for (const [re, out] of PATTERNS) if (re.test(t)) return text.replace(t, t.replace(re, out));
  return null;
}

function translate(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = walker.currentNode; n; n = walker.nextNode()) {
    if (n.nodeType !== 3 || n.parentElement?.closest('script, style, #rationale-text')) continue;
    if (lang === 'es') {
      const es = toSpanish(n.nodeValue);
      if (es && es !== n.nodeValue) { original.set(n, n.nodeValue); n.nodeValue = es; }
    } else if (original.has(n)) { n.nodeValue = original.get(n); original.delete(n); }
  }
  if (node.querySelectorAll) for (const el of node.querySelectorAll('[placeholder], [aria-label], [title]')) {
    for (const attr of ['placeholder', 'aria-label', 'title']) {
      if (!el.hasAttribute(attr)) continue;
      const store = 'data-en-' + attr;
      if (lang === 'es') {
        const es = toSpanish(el.getAttribute(attr));
        if (es) { el.setAttribute(store, el.getAttribute(attr)); el.setAttribute(attr, es); }
      } else if (el.hasAttribute(store)) { el.setAttribute(attr, el.getAttribute(store)); el.removeAttribute(store); }
    }
  }
}

new MutationObserver(records => {
  if (lang !== 'es') return;
  for (const r of records) for (const n of r.addedNodes) {
    // A node re-rendered in the same batch is already detached, with no parent to walk.
    const target = n.nodeType === 3 ? n.parentNode : n;
    if (target?.isConnected) translate(target);
  }
}).observe(document.body, {childList: true, subtree: true});

function setTheme(theme) {
  root.dataset.theme = theme;
  keep('halvian-theme', theme);
  const btn = document.getElementById('theme-toggle');
  btn.setAttribute('aria-pressed', String(theme === 'dark'));
  btn.textContent = theme === 'dark' ? 'Light' : 'Dark';
  if (lang === 'es') translate(btn);
}

function setLang(next) {
  lang = next;
  keep('halvian-lang', next);
  root.lang = next;
  const btn = document.getElementById('lang-toggle');
  btn.textContent = next === 'es' ? 'English' : 'Español';
  btn.setAttribute('lang', next === 'es' ? 'en' : 'es');
  translate(document.body);
  if (current) renderRows();
}

document.getElementById('theme-toggle').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));
document.getElementById('lang-toggle').addEventListener('click', () => setLang(lang === 'es' ? 'en' : 'es'));
document.getElementById('reset-demo').addEventListener('click', () => {
  if (!confirm(lang === 'es' ? '¿Reiniciar la demo? Se borran la saturación, las llegadas y los cambios.' : 'Reset the demo? This clears surge, added arrivals and overrides.')) return;
  try { localStorage.removeItem('halvian-ed-triage-v1'); } catch {}
  location.reload();
});
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.target.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
  const search = document.querySelector('.search input');
  if (search) { e.preventDefault(); search.focus(); }
});

setTheme(saved('halvian-theme') === 'dark' ? 'dark' : 'light');
setLang(lang);
update();
void checkModel();
if (!WEB_DEMO) setInterval(checkModel, 6500);

import { spawn } from 'node:child_process';
import { existsSync, createWriteStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { ACUITY, CUE_KEYS, WAIT_REASON, evidenceKey, formatCues, ruleExplanation } from './public/triage.js';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 4173);
const MODEL_PORT = Number(process.env.TRIAGE_MODEL_PORT || 4174);
const MODEL_NAME = 'Qwen2.5-1.5B-Instruct';
const MODEL_FILE = fileURLToPath(new URL('./.runtime/qwen2.5-1.5b-instruct-q4_k_m.gguf', import.meta.url));
const BUNDLED_BINARY = fileURLToPath(new URL('./.runtime/llama-b7491/llama-server', import.meta.url));
const EXTERNAL_MODEL = process.env.TRIAGE_EXTERNAL_MODEL === '1';
const LOCAL_MODEL_URL = 'http://' + HOST + ':' + MODEL_PORT;
const logFile = fileURLToPath(new URL('./.runtime/llama.log', import.meta.url));
const allowedHosts = new Set([HOST + ':' + PORT, 'localhost:' + PORT, '[::1]:' + PORT]);
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/triage.js', ['triage.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]
]);

let worker;
if (!EXTERNAL_MODEL && existsSync(MODEL_FILE)) {
  const command = existsSync(BUNDLED_BINARY) ? BUNDLED_BINARY : 'llama-server';
  const args = ['--model', MODEL_FILE, '--alias', MODEL_NAME, '--host', HOST, '--port', String(MODEL_PORT),
    '--ctx-size', '4096', '--parallel', '2', '--threads', '5', '--n-gpu-layers', '0', '--no-webui'];
  worker = spawn(command, args, {stdio: ['ignore', 'pipe', 'pipe']});
  const logs = createWriteStream(logFile, {flags: 'w'});
  worker.stdout.pipe(logs, {end: false});
  worker.stderr.pipe(logs, {end: false});
  worker.on('error', error => console.warn('Local language model could not start:', error.code));
  worker.on('close', code => {
    logs.end();
    if (code) console.warn('Local language model exited. See .runtime/llama.log.');
  });
}

const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store'
};
const explanations = new Map();
const pending = new Map();
let startedThisMinute = 0;
let minuteEnds = 0;

function json(res, status, data) {
  res.writeHead(status, {...headers, 'Content-Type': 'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}

async function modelReady() {
  if (!worker && !EXTERNAL_MODEL) return false;
  try {
    const response = await fetch(LOCAL_MODEL_URL + '/health', {signal: AbortSignal.timeout(1500)});
    return response.ok;
  } catch {
    return false;
  }
}

async function readFactors(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 512) return null;
    chunks.push(chunk);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!input || Object.keys(input).sort().join(',') !== 'acuity,cues,waitLevel') return null;
  const {acuity, cues, waitLevel} = input;
  if (!Number.isInteger(acuity) || acuity < 1 || acuity > 5 ||
      !Number.isInteger(waitLevel) || waitLevel < 0 || waitLevel > 3 ||
      !Array.isArray(cues) || cues.length > 3 ||
      !cues.every(cue => CUE_KEYS.includes(cue)) || new Set(cues).size !== cues.length) return null;
  return {acuity, cues, waitLevel};
}

function rationaleGrammar({acuity, cues, waitLevel}) {
  const level = ACUITY[acuity].toLowerCase();
  const observed = formatCues(cues);
  const starts = ['The nurse assigned ' + level + ' acuity.', 'The queue starts from the nurse’s ' + level + ' acuity assessment.'];
  const evidence = observed
    ? [' The ranking also weighs ' + observed + '.', ' Priority also reflects ' + observed + '.']
    : [''];
  const waiting = acuity === 1
    ? [' Immediate cases remain ahead of other acuity levels, regardless of wait.',
      ' Wait time cannot move other acuity levels ahead of an immediate case.']
    : [
      [' The short wait adds little to the priority.', ' The wait is still short, so it has little effect on the rank.'],
      [' Time already spent waiting adds some priority.', ' The wait so far raises the suggested priority a little.'],
      [' The extended wait adds more priority among similar patients.', ' The extended wait helps move this patient ahead of similar patients with shorter waits.'],
      [' The prolonged wait carries more weight when comparing similar patients.', ' Among similar patients, the prolonged wait gives this case a larger priority boost.']
    ][waitLevel];
  const alternatives = [
    ...starts.flatMap(start => evidence.flatMap(cue => waiting.map(wait => start + cue + wait))),
    ...waiting.flatMap(wait => starts.flatMap(start => evidence.map(cue => wait.trimStart() + ' ' + start + cue)))
  ];
  const grammar = 'root ::= ' + alternatives.map(text => JSON.stringify(text)).join(' | ');
  return {grammar, alternatives};
}

async function describe(factors) {
  const acuity = ACUITY[factors.acuity].toLowerCase();
  const wait = factors.acuity === 1 ? 'immediate cases stay ahead of other acuity levels regardless of wait' : WAIT_REASON[factors.waitLevel];
  const cueText = formatCues(factors.cues);
  const facts = ['Nurse-assigned acuity: ' + acuity + '.',
    ...(cueText ? ['Priority cues: ' + cueText + '.'] : []), 'Wait effect: ' + wait + '.'].join(' ');
  const heuristic = ruleExplanation(factors);
  const {grammar, alternatives} = rationaleGrammar(factors);
  try {
    const upstream = await fetch(LOCAL_MODEL_URL + '/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(20000),
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        model: MODEL_NAME,
        temperature: 0,
        max_tokens: 96,
        grammar,
        messages: [
          {role: 'system', content: 'Explain the suggested position of one synthetic emergency department patient in plain English. Lead with the strongest ranking factor. Use only nurse-assigned acuity, the observed cues, and the supplied effect of the wait.'},
          {role: 'user', content: facts}
        ]
      })
    });
    if (!upstream.ok) return {text: heuristic, source: 'rules'};
    const result = await upstream.json();
    const text = result?.choices?.[0]?.message?.content?.trim();
    return alternatives.includes(text) ? {text, source: 'llm', model: MODEL_NAME} : {text: heuristic, source: 'rules'};
  } catch {
    return {text: heuristic, source: 'rules'};
  }
}

async function explain(req, res) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '') ||
      (req.headers.origin && !allowedHosts.has(req.headers.origin.replace(/^http:\/\//, ''))) ||
      Number(req.headers['content-length']) > 512) return json(res, 400, {error: 'Invalid request.'});
  const factors = await readFactors(req).catch(() => null);
  if (!factors) return json(res, 400, {error: 'Invalid queue evidence.'});
  const key = evidenceKey(factors);
  if (explanations.has(key)) return json(res, 200, explanations.get(key));
  if (pending.has(key)) return json(res, 200, await pending.get(key));

  if (Date.now() > minuteEnds) {
    startedThisMinute = 0;
    minuteEnds = Date.now() + 60000;
  }
  if (pending.size >= 4 || startedThisMinute >= 70) {
    return json(res, 429, {error: 'The local model is busy.'});
  }
  if (!(await modelReady())) return json(res, 503, {error: 'The local model is unavailable.'});
  if (pending.has(key)) return json(res, 200, await pending.get(key));
  if (pending.size >= 4 || startedThisMinute >= 70) return json(res, 429, {error: 'The local model is busy.'});

  startedThisMinute += 1;
  const job = describe(factors);
  pending.set(key, job);
  const result = await job;
  if (explanations.size >= 512) explanations.delete(explanations.keys().next().value);
  if (result.source === 'llm') explanations.set(key, result);
  pending.delete(key);
  return json(res, 200, result);
}

const server = createServer(async (req, res) => {
  if (!allowedHosts.has(req.headers.host)) return json(res, 403, {error: 'Open the loopback demo URL.'});
  try {
    const path = new URL(req.url, 'http://' + HOST).pathname;
    if (req.method === 'GET' && path === '/api/model') {
      return json(res, 200, {ready: await modelReady(), model: MODEL_NAME, configured: Boolean(worker || EXTERNAL_MODEL)});
    }
    if (req.method === 'POST' && path === '/api/explanation') return await explain(req, res);
    if (req.method !== 'GET' || !assets.has(path)) return json(res, 404, {error: 'Page not found.'});
    const [file, type] = assets.get(path);
    const data = await readFile(new URL('./public/' + file, import.meta.url));
    res.writeHead(200, {...headers, 'Content-Type': type});
    res.end(data);
  } catch {
    if (!res.headersSent) json(res, 500, {error: 'The demo could not complete that request.'});
    else res.end();
  }
});
server.requestTimeout = 25000;
server.listen(PORT, HOST, () => console.log('Halvian ED Triage: http://' + HOST + ':' + PORT));
server.on('error', error => {
  worker?.kill();
  console.error(error.message);
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    worker?.kill();
    server.close();
  });
}

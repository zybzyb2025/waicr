'use strict';

require('dotenv').config({ path: __dirname + '/.env' });

const express  = require('express');
const path     = require('path');
const Database = require('better-sqlite3');
const { STATEMENTS } = require('./statements-index');

const app  = express();
const PORT = process.env.PORT || 3001;
const EXPORT_KEY = process.env.EXPORT_KEY;

if (!EXPORT_KEY) {
  console.error('FATAL: EXPORT_KEY not set in .env — refusing to start');
  process.exit(1);
}

// ── SQLite ────────────────────────────────────────────────────────────────────

const db = new Database(path.join(__dirname, 'survey.db'));
db.pragma('journal_mode = WAL');   // safe concurrent reads

db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    submitted_at             TEXT,
    participant_name         TEXT UNIQUE NOT NULL,
    pqmethod_vector          TEXT,
    statement_scores         TEXT,
    ranking_minus4           TEXT,
    ranking_minus3           TEXT,
    ranking_minus2           TEXT,
    ranking_minus1           TEXT,
    ranking_0                TEXT,
    ranking_plus1            TEXT,
    ranking_plus2            TEXT,
    ranking_plus3            TEXT,
    ranking_plus4            TEXT,
    ranking_full             TEXT,
    q1_plus4_statements      TEXT,
    q1_reason                TEXT,
    q2_minus4_statements     TEXT,
    q2_reason                TEXT,
    q3_overall_view          TEXT,
    q4_unclear_statements    TEXT,
    q5_missing_position      TEXT,
    q6_other_comments        TEXT,
    expert_rated_country     TEXT,
    expert_familiarity       TEXT,
    expert_scores            TEXT,
    expert_confidence        TEXT,
    expert_ratings_json      TEXT,
    expert_vignettes         TEXT,
    expert_vignettes_json    TEXT,
    expert_overall_rating    TEXT,
    expert_strength          TEXT,
    expert_weakness          TEXT,
    expert_iteration_example TEXT,
    expert_missed_dimension  TEXT,
    consent_given            TEXT,
    primary_role             TEXT,
    field_of_expertise       TEXT,
    nationality              TEXT,
    age                      TEXT,
    years_experience         TEXT,
    position_affiliation     TEXT,
    interview_willing        TEXT,
    interview_email          TEXT,
    interview_preferred_times TEXT,
    participant_ip           TEXT,
    consent_version          TEXT,
    statement_order          TEXT,
    survey_started_at        TEXT,
    qsort_started_at         TEXT,
    qsort_completed_at       TEXT,
    qsort_seconds            TEXT
  )
`);

// ── Migration: add new columns to existing databases ─────────────────────────
const existingCols = new Set(
  db.prepare("PRAGMA table_info(submissions)").all().map(r => r.name)
);
const newCols = {
  participant_ip:    'TEXT',
  consent_version:   'TEXT',
  statement_order:   'TEXT',
  survey_started_at: 'TEXT',
  qsort_started_at:  'TEXT',
  qsort_completed_at:'TEXT',
  qsort_seconds:     'TEXT',
};
for (const [col, type] of Object.entries(newCols)) {
  if (!existingCols.has(col)) {
    db.exec(`ALTER TABLE submissions ADD COLUMN ${col} ${type}`);
    console.log(`[migration] added column: ${col}`);
  }
}

const INSERT = db.prepare(`
  INSERT INTO submissions (
    submitted_at, participant_name, pqmethod_vector, statement_scores,
    ranking_minus4, ranking_minus3, ranking_minus2, ranking_minus1,
    ranking_0, ranking_plus1, ranking_plus2, ranking_plus3, ranking_plus4,
    ranking_full,
    q1_plus4_statements, q1_reason, q2_minus4_statements, q2_reason,
    q3_overall_view, q4_unclear_statements, q5_missing_position, q6_other_comments,
    expert_rated_country, expert_familiarity, expert_scores, expert_confidence,
    expert_ratings_json, expert_vignettes, expert_vignettes_json,
    expert_overall_rating, expert_strength, expert_weakness,
    expert_iteration_example, expert_missed_dimension,
    consent_given, primary_role, field_of_expertise, nationality, age,
    years_experience, position_affiliation,
    interview_willing, interview_email, interview_preferred_times,
    participant_ip, consent_version, statement_order,
    survey_started_at, qsort_started_at, qsort_completed_at, qsort_seconds
  ) VALUES (
    ?,?,?,?, ?,?,?,?, ?,?,?,?,?,
    ?, ?,?,?,?, ?,?,?,?,
    ?,?,?,?, ?,?,?, ?,?,?, ?,?,
    ?,?,?,?,?, ?,?, ?,?,?,
    ?,?,?, ?,?,?,?
  )
`);

// ── Validation ────────────────────────────────────────────────────────────────

const GRID_CAPACITY = { '-4':1, '-3':3, '-2':4, '-1':5, '0':6, '1':5, '2':4, '3':3, '4':1 };
const TOTAL = 32;

function validatePayload(body) {
  const errors = [];

  if (!body.participant_name?.trim())
    errors.push('Name is required');

  const allIds = new Set();
  let total = 0;

  for (const col of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
    // Note: frontend sends ranking_0 (not ranking_plus0) for the neutral column
    const key = col < 0  ? `ranking_minus${Math.abs(col)}`
              : col === 0 ? 'ranking_0'
              :              `ranking_plus${col}`;

    const ids = (body[key] || '')
      .split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));
    const cap = GRID_CAPACITY[String(col)];

    if (ids.length !== cap)
      errors.push(`Column ${col}: expected ${cap} statements, got ${ids.length}`);

    for (const id of ids) {
      if (allIds.has(id)) errors.push(`Duplicate statement ${id}`);
      allIds.add(id);
    }
    total += ids.length;
  }

  if (total !== TOTAL)
    errors.push(`Total: expected ${TOTAL}, got ${total}`);
  for (let i = 1; i <= TOTAL; i++)
    if (!allIds.has(i)) errors.push(`Missing statement ${i}`);

  if (!body.q1_reason?.trim())       errors.push('Q1 reason is required');
  if (!body.q2_reason?.trim())       errors.push('Q2 reason is required');
  if (!body.q3_overall_view?.trim()) errors.push('Q3 overall view is required');
  if (!body.primary_role)            errors.push('Primary role is required');
  if (!body.years_experience)        errors.push('Years of experience is required');
  if (!body.expert_rated_country?.trim())
    errors.push('Part 2: rated country is required');

  return errors;
}

// ── Middleware ────────────────────────────────────────────────────────────────

app.use(express.json({ limit: '8mb' }));

app.use((req, res, next) => {
  const origin = process.env.CORS_ORIGIN || '*';
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── API routes ────────────────────────────────────────────────────────────────
  const origin = process.env.CORS_ORIGIN || '*';
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
  const origin = process.env.CORS_ORIGIN || '*';
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── API routes ────────────────────────────────────────────────────────────────

// ── Server-side pqmethod_vector recomputation ────────────────────────────────
// Recomputes the score vector from the validated ranking columns so the stored
// vector is always authoritative and cannot drift from what the frontend sent.
function computePQMethodVector(body) {
  const scores = new Array(32).fill(0);
  for (const col of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
    const key = col < 0 ? `ranking_minus${Math.abs(col)}` : col === 0 ? 'ranking_0' : `ranking_plus${col}`;
    const ids = (body[key] || '').split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));
    for (const id of ids) {
      if (id >= 1 && id <= 32) scores[id - 1] = col;
    }
  }
  return scores.join(' ');
}

// POST /api/submit — receive survey submission
app.post('/api/submit', (req, res) => {
  const body = req.body || {};

  // Record IP for audit trail (not used for rate limiting)
  const clientIp = req.headers['x-real-ip'] || req.headers['x-forwarded-for']?.split(',')[0].trim() || req.ip || '';

  const errors = validatePayload(body);
  if (errors.length)
    return res.status(400).json({ code: -1, message: 'Validation failed', errors });

  const name = (body.participant_name || '').trim().replace(/\s+/g, ' ');

  // Deduplication check
  const dup = db.prepare('SELECT id FROM submissions WHERE participant_name = ?').get(name);
  if (dup)
    return res.status(409).json({
      code: -1,
      message: 'Duplicate submission',
      detail: `A submission from "${name}" has already been recorded.`,
    });

  const scores = typeof body.statement_scores === 'object'
    ? JSON.stringify(body.statement_scores)
    : (body.statement_scores || '');

  try {
    const result = INSERT.run(
      body.submitted_at || new Date().toISOString(),
      name,
      computePQMethodVector(body),
      scores,
      body.ranking_minus4           || '',
      body.ranking_minus3           || '',
      body.ranking_minus2           || '',
      body.ranking_minus1           || '',
      body.ranking_0                || '',
      body.ranking_plus1            || '',
      body.ranking_plus2            || '',
      body.ranking_plus3            || '',
      body.ranking_plus4            || '',
      body.ranking_full             || '',
      body.q1_plus4_statements      || '',
      body.q1_reason                || '',
      body.q2_minus4_statements     || '',
      body.q2_reason                || '',
      body.q3_overall_view          || '',
      body.q4_unclear_statements    || '',
      body.q5_missing_position      || '',
      body.q6_other_comments        || '',
      body.expert_rated_country     || '',
      String(body.expert_familiarity  ?? ''),
      body.expert_scores            || '',
      body.expert_confidence        || '',
      body.expert_ratings_json      || '',
      body.expert_vignettes         || '',
      body.expert_vignettes_json    || '',
      String(body.expert_overall_rating ?? ''),
      body.expert_strength          || '',
      body.expert_weakness          || '',
      body.expert_iteration_example || '',
      body.expert_missed_dimension  || '',
      body.consent_given            || '',
      body.primary_role             || '',
      body.field_of_expertise       || '',
      body.nationality              || '',
      body.age                      || '',
      body.years_experience         || '',
      body.position_affiliation     || '',
      body.interview_willing        || '',
      body.interview_email          || '',
      body.interview_preferred_times|| '',
      clientIp,
      body.consent_version          || '1.0',
      body.statement_order          || '',
      body.survey_started_at        || '',
      body.qsort_started_at         || '',
      body.qsort_completed_at       || '',
      body.qsort_seconds            || '',
    );
    console.log(`[submit] saved id=${result.lastInsertRowid} name="${name}"`);
    res.json({ code: 0, message: 'Survey submitted successfully', data: { id: result.lastInsertRowid } });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        code: -1,
        message: 'Duplicate submission',
        detail: `A submission from "${name}" has already been recorded.`,
      });
    }
    console.error('[submit] DB error:', err.message);
    res.status(500).json({ code: -1, message: 'Database error' });
  }
});

// ── Export routes (key-protected) ─────────────────────────────────────────────

function requireKey(req, res) {
  if (req.query.key !== EXPORT_KEY) {
    res.status(403).json({ error: 'Invalid export key' });
    return false;
  }
  return true;
}

// GET /api/count?key=X — quick status check
app.get('/api/count', (req, res) => {
  if (!requireKey(req, res)) return;
  const { count } = db.prepare('SELECT COUNT(*) as count FROM submissions').get();
  const latest = db.prepare('SELECT submitted_at, participant_name FROM submissions ORDER BY id DESC LIMIT 1').get();
  res.json({ count, latest: latest || null });
});

// GET /api/export.csv?key=X — full data as CSV (BOM-prefixed, Excel-safe)
app.get('/api/export.csv', (req, res) => {
  if (!requireKey(req, res)) return;

  const rows = db.prepare('SELECT * FROM submissions ORDER BY id ASC').all();
  if (!rows.length) return res.status(200).send('No submissions yet.\n');

  const COLS = Object.keys(rows[0]);

  function csvCell(v) {
    const s = String(v ?? '');
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"'
      : s;
  }

  const lines = [
    COLS.join(','),
    ...rows.map(r => COLS.map(c => csvCell(r[c])).join(',')),
  ];

  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="survey_${date}.csv"`);
  res.send('﻿' + lines.join('\n'));   // BOM for Excel
});

// GET /api/export-pqm?key=X — PQMethod .dat file
// Format: 8-char participant label + space-separated scores for 32 statements
app.get('/api/export-pqm', (req, res) => {
  if (!requireKey(req, res)) return;

  const rows = db.prepare(
    'SELECT participant_name, pqmethod_vector FROM submissions ORDER BY id ASC'
  ).all();
  if (!rows.length) return res.status(200).send('No submissions yet.\n');

  const lines = rows.map((r, i) => {
    const label = `P${String(i + 1).padStart(2, '0')}      `.slice(0, 8);
    return `${label}${r.pqmethod_vector}`;
  });

  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="qsort_${date}.dat"`);
  res.send(lines.join('\n') + '\n');
});

// ── Expert data helpers ───────────────────────────────────────────────────────

const EXPERT_ITEMS = [
  'D1.1','D1.2','D1.3','D1.4','D1.5',
  'D2.1','D2.2','D2.3','D2.4','D2.5',
  'D3.1','D3.2','D3.3','D3.4','D3.5',
  'D4.1','D4.2','D4.3','D4.4','D4.5',
  'D5.1','D5.2','D5.3','D5.4','D5.5',
  'D6.1','D6.2','D6.3','D6.4','D6.5',
];

const EXPERT_DIMENSIONS = {
  D1: ['D1.1','D1.2','D1.3','D1.4','D1.5'],
  D2: ['D2.1','D2.2','D2.3','D2.4','D2.5'],
  D3: ['D3.1','D3.2','D3.3','D3.4','D3.5'],
  D4: ['D4.1','D4.2','D4.3','D4.4','D4.5'],
  D5: ['D5.1','D5.2','D5.3','D5.4','D5.5'],
  D6: ['D6.1','D6.2','D6.3','D6.4','D6.5'],
};

// Confidence-weighted dimension score: Σ(score × conf) / Σ(conf), excludes conf=0 items
function computeDimScore(ratings, items) {
  let sumScore = 0, sumConf = 0;
  for (const id of items) {
    const r = ratings[id];
    if (!r) continue;
    const s = Number(r.score);
    const c = Number(r.confidence);
    if (isNaN(s) || r.score === null || isNaN(c) || c === 0) continue;
    sumScore += s * c;
    sumConf  += c;
  }
  return sumConf > 0 ? (sumScore / sumConf).toFixed(3) : '';
}

// GET /api/export-expert-wide.csv?key=X
// Wide format: 30 score cols + 30 confidence cols + 6 dim averages + overall capacity index
app.get('/api/export-expert-wide.csv', (req, res) => {
  if (!requireKey(req, res)) return;

  const rows = db.prepare(`
    SELECT id, submitted_at, participant_name,
           expert_rated_country, expert_familiarity,
           expert_ratings_json, expert_vignettes_json,
           expert_overall_rating,
           expert_strength, expert_weakness,
           expert_iteration_example, expert_missed_dimension
    FROM submissions ORDER BY id ASC
  `).all();

  if (!rows.length) return res.status(200).send('No submissions yet.\n');

  function csvCell(v) {
    const s = String(v ?? '');
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const scoreHeaders = EXPERT_ITEMS.map(id => id.replace('.', '_') + '_score');
  const confHeaders  = EXPERT_ITEMS.map(id => id.replace('.', '_') + '_conf');
  const dimHeaders   = Object.keys(EXPERT_DIMENSIONS).map(d => d + '_avg');
  const vigCols      = ['X','Y','Z','A','B','C','M','N','O'];

  const header = [
    'id','submitted_at','participant_name','rated_country','familiarity',
    ...scoreHeaders,
    ...confHeaders,
    ...dimHeaders,
    'overall_capacity_index',
    'expert_overall_rating',
    ...vigCols.map(k => 'vig_' + k),
    'strength','weakness','iteration_example','missed_dimension',
  ];

  const lines = [header.join(',')];

  for (const row of rows) {
    let ratings = {};
    try { ratings = JSON.parse(row.expert_ratings_json || '{}'); } catch { /* */ }
    let vignettes = {};
    try { vignettes = JSON.parse(row.expert_vignettes_json || '{}'); } catch { /* */ }

    const scores = EXPERT_ITEMS.map(id => {
      const r = ratings[id];
      return (r && r.score !== null && r.score !== undefined) ? r.score : '';
    });
    const confs = EXPERT_ITEMS.map(id => {
      const r = ratings[id];
      return (r && r.confidence !== null && r.confidence !== undefined) ? r.confidence : '';
    });

    const dimScores = Object.entries(EXPERT_DIMENSIONS).map(([, items]) =>
      computeDimScore(ratings, items)
    );
    const validDimScores = dimScores.filter(v => v !== '').map(Number);
    const overallIndex = validDimScores.length > 0
      ? (validDimScores.reduce((a, b) => a + b, 0) / validDimScores.length).toFixed(3)
      : '';

    const cols = [
      row.id, row.submitted_at, row.participant_name,
      row.expert_rated_country, row.expert_familiarity,
      ...scores, ...confs, ...dimScores,
      overallIndex, row.expert_overall_rating,
      ...vigCols.map(k => vignettes[k] != null ? vignettes[k] : ''),
      row.expert_strength, row.expert_weakness,
      row.expert_iteration_example, row.expert_missed_dimension,
    ];
    lines.push(cols.map(csvCell).join(','));
  }

  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="expert_wide_${date}.csv"`);
  res.send('﻿' + lines.join('\n'));
});

// GET /api/export-qsort-matrix.csv?key=X
// Wide Q-sort matrix: rows = participants, columns = S01…S32, values = -4 to +4
// Direct import format for R qmethod package and KADE
app.get('/api/export-qsort-matrix.csv', (req, res) => {
  if (!requireKey(req, res)) return;

  const rows = db.prepare(`
    SELECT participant_name, statement_scores
    FROM submissions ORDER BY id ASC
  `).all();

  if (!rows.length) return res.status(200).send('No submissions yet.\n');

  function csvCell(v) {
    const s = String(v ?? '');
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const stmtCols = Array.from({ length: 32 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
  const header = ['participant_name', ...stmtCols];
  const lines = [header.join(',')];

  for (const row of rows) {
    let scores = {};
    try { scores = JSON.parse(row.statement_scores || '{}'); } catch { /* */ }
    const cols = [
      row.participant_name,
      ...Array.from({ length: 32 }, (_, i) => {
        const v = scores[String(i + 1)];
        return v !== undefined ? v : '';
      }),
    ];
    lines.push(cols.map(csvCell).join(','));
  }

  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="qsort_matrix_${date}.csv"`);
  res.send('﻿' + lines.join('\n'));
});

// GET /api/export-statements.csv?key=X — Q-set index (ID, paradigm, dimension, text)
// Use alongside export-pqm to map score positions to statement content in PQMethod
app.get('/api/export-statements.csv', (req, res) => {
  if (!requireKey(req, res)) return;

  function csvCell(v) {
    const s = String(v ?? '');
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const header = 'position,id,paradigm,dimension,text';
  const lines = [header, ...STATEMENTS.map((s, i) =>
    [i + 1, s.id, s.paradigm, s.dimension, s.text].map(csvCell).join(',')
  )];

  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="qset_v15_index.csv"');
  res.send('﻿' + lines.join('\n'));
});

// GET /api/export-pqm-config.txt?key=X — PQMethod companion file
// Contains: forced distribution, statement list, and participant count
// Import the .dat file into PQMethod; use this file as the reference sheet
app.get('/api/export-pqm-config.txt', (req, res) => {
  if (!requireKey(req, res)) return;

  const { count } = db.prepare('SELECT COUNT(*) as count FROM submissions').get();
  const date = new Date().toISOString().slice(0, 10);

  const lines = [
    `PQMethod Reference File — AI Governance Paradigm Q-Study`,
    `Generated: ${date}`,
    ``,
    `=== Study Parameters ===`,
    `Q-Set version   : v15`,
    `N statements    : 32`,
    `N participants  : ${count}`,
    `Distribution    : 1-3-4-5-6-5-4-3-1  (columns -4 to +4)`,
    `Factor rotation : Centroid + Varimax (recommended)`,
    ``,
    `=== Statement List (position → content) ===`,
    `Position  ID    Paradigm              Dimension   Text`,
    `--------  ----  --------------------  ----------  ----`,
    ...STATEMENTS.map((s, i) => {
      const pos  = String(i + 1).padStart(8);
      const id   = String(s.id).padStart(4);
      const para = s.paradigm.padEnd(20);
      const dim  = s.dimension.padEnd(10);
      return `${pos}  ${id}  ${para}  ${dim}  ${s.text}`;
    }),
    ``,
    `=== PQMethod Import Instructions ===`,
    `1. Open PQMethod and create a new project.`,
    `2. Set number of statements = 32, set distribution to 1-3-4-5-6-5-4-3-1.`,
    `3. Import qsort_<date>.dat (from /api/export-pqm) as the data file.`,
    `4. Label each Q-sort position using the statement list above.`,
    `5. Run centroid factor analysis; rotate with varimax.`,
    `6. Extract factors until eigenvalue < 1 or scree plot levels off.`,
    ``,
    `Alternatively, use R package 'qmethod':`,
    `  df <- read.csv("qsort_matrix_<date>.csv", row.names=1)`,
    `  results <- qmethod(df, nfactors=4, rotation="varimax")`,
    `  summary(results)`,
  ];

  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="pqmethod_config_${date}.txt"`);
  res.send(lines.join('\n') + '\n');
});

// GET /api/export-expert.csv?key=X — Part 2 expert ratings only, one row per participant
app.get('/api/export-expert.csv', (req, res) => {
  if (!requireKey(req, res)) return;

  const rows = db.prepare(`
    SELECT id, submitted_at, participant_name,
           expert_rated_country, expert_familiarity,
           expert_scores, expert_confidence, expert_ratings_json,
           expert_vignettes, expert_overall_rating,
           expert_strength, expert_weakness,
           expert_iteration_example, expert_missed_dimension
    FROM submissions ORDER BY id ASC
  `).all();

  if (!rows.length) return res.status(200).send('No submissions yet.\n');

  const COLS = Object.keys(rows[0]);
  function csvCell(v) {
    const s = String(v ?? '');
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const lines = [COLS.join(','), ...rows.map(r => COLS.map(c => csvCell(r[c])).join(','))];
  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="expert_${date}.csv"`);
  res.send('﻿' + lines.join('\n'));
});

// ── Static frontend ───────────────────────────────────────────────────────────
// Must be AFTER all /api/ routes

const DIST = path.join(__dirname, '../app/dist');
app.use(express.static(DIST));
app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`Survey server listening on port ${PORT}`);
  console.log(`Submissions: http://localhost:${PORT}/api/count?key=<EXPORT_KEY>`);
});

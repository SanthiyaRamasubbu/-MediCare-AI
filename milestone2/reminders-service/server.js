const http = require('http');
const express = require('express');
const cors = require('cors');
const { WebSocketServer, WebSocket } = require('ws');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../backend/.env'), override: true });

const PORT = process.env.REMINDERS_PORT || 5001;
const DB_PATH = path.resolve(__dirname, '../Database/patients.sqlite3');
const REMINDERS_AUTH_SECRET = process.env.REMINDERS_AUTH_SECRET;

if (!REMINDERS_AUTH_SECRET || REMINDERS_AUTH_SECRET.length < 32) {
  throw new Error('REMINDERS_AUTH_SECRET is missing or too short in milestone2/backend/.env');
}
const REMINDER_META_PREFIX = '__AHEA_REMINDER_META_V1__';

// Initialize SQLite connection
const db = new DatabaseSync(DB_PATH);

// Initialize DB tables and migrations safely
function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      due_at TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_reminders_patient_due
    ON reminders(patient_id, due_at, id);

    CREATE TABLE IF NOT EXISTS reminder_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reminder_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('taken', 'skipped', 'snoozed')),
      snoozed_until TEXT,
      action_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(reminder_id, scheduled_date, scheduled_time),
      FOREIGN KEY (reminder_id) REFERENCES reminders(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_reminder_logs_patient_date
    ON reminder_logs(patient_id, scheduled_date);
  `);
  console.log('[Reminders Service] Database initialized with reminder_logs.');
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

initDatabase();

const app = express();
app.use(cors({
  origin: true, // Allow frontend origin
  credentials: true,
}));
app.use(express.json());

// Verify a short-lived signed ticket issued by Flask.
// The ticket format is: base64url(payload).base64url(HMAC-SHA256(payload))
function verifyReminderTicket(token) {
  if (typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSignature] = parts;
  if (!encodedPayload || !encodedSignature) return null;

  let actualSignature;
  try {
    actualSignature = Buffer.from(encodedSignature, 'base64url');
  } catch {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', REMINDERS_AUTH_SECRET)
    .update(encodedPayload)
    .digest();

  if (
    actualSignature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(actualSignature, expectedSignature)
  ) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
  } catch {
    return null;
  }

  if (!Number.isSafeInteger(payload.patient_id) || payload.patient_id <= 0) {
    return null;
  }

  if (!Number.isSafeInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  return payload.patient_id;
}

// REST requests must carry a signed ticket in the Authorization header.
// Patient IDs from headers, query parameters, or unsigned cookies are never trusted.
function extractPatientId(req) {
  const authorization = req.headers.authorization || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? verifyReminderTicket(match[1]) : null;
}

// Authentication middleware
function requireAuth(req, res, next) {
  const patientId = extractPatientId(req);
  if (!patientId) {
    return res.status(401).json({ success: false, message: 'Please log in to manage medication reminders.' });
  }

  // Verify patient exists in DB
  const patient = db.prepare('SELECT id, first_name, last_name, email FROM patients WHERE id = ?').get(patientId);
  if (!patient) {
    return res.status(401).json({ success: false, message: 'Patient account not found.' });
  }

  req.patient = patient;
  req.patientId = patientId;
  next();
}

// Helper: parse reminder metadata stored in notes
function parseNotes(notes) {
  const raw = String(notes || '');
  if (raw.startsWith(REMINDER_META_PREFIX)) {
    try {
      const data = JSON.parse(raw.slice(REMINDER_META_PREFIX.length));
      return {
        category: data.category || 'medicine',
        repeatMode: data.repeatMode || 'once',
        specificDays: Array.isArray(data.specificDays) ? data.specificDays : [],
        times: Array.isArray(data.times) ? data.times : [],
        startDate: data.startDate || '',
        endDate: data.endDate || '',
        dosage: data.dosage || '',
        userNotes: data.userNotes || '',
        enabled: data.enabled !== false,
        snoozeUntil: data.snoozeUntil || null,
        ...data,
      };
    } catch {
      // Fall through
    }
  }
  return {
    category: 'medicine',
    repeatMode: 'once',
    specificDays: [],
    times: [],
    startDate: '',
    endDate: '',
    dosage: '',
    userNotes: raw,
    enabled: true,
    snoozeUntil: null,
  };
}

// Helper: encode metadata into notes field
function encodeNotes(meta) {
  return `${REMINDER_META_PREFIX}${JSON.stringify(meta)}`;
}

// Helper: format reminder output object
function formatReminder(row, logs = []) {
  const meta = parseNotes(row.notes);
  const times = (meta.times && meta.times.length) ? meta.times : [String(row.due_at || '').slice(11, 16)].filter(Boolean);

  return {
    id: row.id,
    patientId: row.patient_id,
    title: row.title,
    notes: row.notes,
    dueAt: row.due_at,
    completed: Boolean(row.is_done),
    createdAt: row.created_at,
    category: meta.category || 'medicine',
    repeatMode: meta.repeatMode || 'once',
    specificDays: meta.specificDays || [],
    times,
    startDate: meta.startDate || String(row.due_at || '').slice(0, 10),
    endDate: meta.endDate || '',
    dosage: meta.dosage || '',
    userNotes: meta.userNotes || '',
    enabled: meta.enabled !== false,
    snoozeUntil: meta.snoozeUntil || null,
    logs: logs.filter((l) => l.reminder_id === row.id).map((l) => ({
      scheduledDate: l.scheduled_date,
      scheduledTime: l.scheduled_time,
      status: l.status,
      snoozedUntil: l.snoozed_until,
      actionAt: l.action_at,
    })),
  };
}

// REST ENDPOINTS

// 1. GET /api/reminders
app.get('/api/reminders', requireAuth, (req, res) => {
  const reminders = db.prepare(
    'SELECT id, patient_id, title, notes, due_at, is_done, created_at FROM reminders WHERE patient_id = ? ORDER BY is_done ASC, due_at ASC, id DESC'
  ).all(req.patientId);

  const logs = db.prepare(
    'SELECT reminder_id, scheduled_date, scheduled_time, status, snoozed_until, action_at FROM reminder_logs WHERE patient_id = ?'
  ).all(req.patientId);

  const formatted = reminders.map((r) => formatReminder(r, logs));
  res.json({ success: true, reminders: formatted });
});

// 2. POST /api/reminders
app.post('/api/reminders', requireAuth, (req, res) => {
  const {
    title,
    category = 'medicine',
    repeatMode = 'once',
    specificDays = [],
    times = [],
    startDate = getLocalDateString(),
    endDate = '',
    dosage = '',
    userNotes = '',
  } = req.body || {};

  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    return res.status(400).json({ success: false, message: 'Reminder title is required.' });
  }

  const cleanTimes = Array.isArray(times) && times.length
    ? times.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
    : ['08:00'];

  const dueTime = cleanTimes[0] || '08:00';
  const dueAt = `${startDate}T${dueTime}:00`;

  const meta = {
    category: ['medicine', 'appointment', 'test', 'other'].includes(category) ? category : 'medicine',
    repeatMode: ['once', 'daily', 'specific'].includes(repeatMode) ? repeatMode : 'once',
    specificDays: Array.isArray(specificDays) ? specificDays : [],
    times: cleanTimes,
    startDate,
    endDate: endDate || '',
    dosage: String(dosage || '').trim(),
    userNotes: String(userNotes || '').trim(),
    enabled: true,
    snoozeUntil: null,
  };

  const encodedNotes = encodeNotes(meta);

  const insert = db.prepare(
    'INSERT INTO reminders (patient_id, title, notes, due_at, is_done) VALUES (?, ?, ?, ?, 0)'
  ).run(req.patientId, cleanTitle, encodedNotes, dueAt);

  const newReminderRow = db.prepare(
    'SELECT id, patient_id, title, notes, due_at, is_done, created_at FROM reminders WHERE id = ?'
  ).get(insert.lastInsertRowid);

  const formatted = formatReminder(newReminderRow, []);

  // Broadcast real-time WebSocket update
  broadcastToPatient(req.patientId, {
    type: 'REMINDER_CREATED',
    reminder: formatted,
  });

  res.status(201).json({ success: true, reminder: formatted });
});

// 3. PUT /api/reminders/:id (full edit)
app.put('/api/reminders/:id', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const existingMeta = parseNotes(existing.notes);
  const {
    title,
    category = existingMeta.category,
    repeatMode = existingMeta.repeatMode,
    specificDays = existingMeta.specificDays,
    times = existingMeta.times,
    startDate = existingMeta.startDate,
    endDate = existingMeta.endDate,
    dosage = existingMeta.dosage,
    userNotes = existingMeta.userNotes,
    enabled = existingMeta.enabled,
    completed = Boolean(existing.is_done),
  } = req.body || {};

  const cleanTitle = String(title || existing.title).trim();
  const cleanTimes = Array.isArray(times) && times.length
    ? times.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
    : (existingMeta.times.length ? existingMeta.times : ['08:00']);

  const dueTime = cleanTimes[0] || '08:00';
  const dueAt = `${startDate}T${dueTime}:00`;

  const meta = {
    ...existingMeta,
    category: ['medicine', 'appointment', 'test', 'other'].includes(category) ? category : 'medicine',
    repeatMode: ['once', 'daily', 'specific'].includes(repeatMode) ? repeatMode : 'once',
    specificDays: Array.isArray(specificDays) ? specificDays : [],
    times: cleanTimes,
    startDate,
    endDate: endDate || '',
    dosage: String(dosage !== undefined ? dosage : existingMeta.dosage).trim(),
    userNotes: String(userNotes !== undefined ? userNotes : existingMeta.userNotes).trim(),
    enabled: enabled !== false,
  };

  const encodedNotes = encodeNotes(meta);
  const isDoneVal = completed ? 1 : 0;

  db.prepare(
    'UPDATE reminders SET title = ?, notes = ?, due_at = ?, is_done = ? WHERE id = ? AND patient_id = ?'
  ).run(cleanTitle, encodedNotes, dueAt, isDoneVal, reminderId, req.patientId);

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_UPDATED',
    reminder: formatted,
  });

  res.json({ success: true, reminder: formatted });
});

// 4. PATCH /api/reminders/:id/toggle (enable/disable)
app.patch('/api/reminders/:id/toggle', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const meta = parseNotes(existing.notes);
  const willBeEnabled = req.body && typeof req.body.enabled === 'boolean' ? req.body.enabled : !meta.enabled;
  meta.enabled = willBeEnabled;

  const encodedNotes = encodeNotes(meta);
  db.prepare('UPDATE reminders SET notes = ? WHERE id = ?').run(encodedNotes, reminderId);

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_UPDATED',
    reminder: formatted,
  });

  res.json({ success: true, reminder: formatted });
});

// 5. POST /api/reminders/:id/take (mark taken)
app.post('/api/reminders/:id/take', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const { date = getLocalDateString(), time = '08:00' } = req.body || {};

  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const meta = parseNotes(existing.notes);

  // If one-time reminder, automatically complete it in the reminders table!
  if (meta.repeatMode === 'once') {
    db.prepare('UPDATE reminders SET is_done = 1 WHERE id = ?').run(reminderId);
  }

  // Record action in reminder_logs
  db.prepare(`
    INSERT INTO reminder_logs (reminder_id, patient_id, scheduled_date, scheduled_time, status, action_at)
    VALUES (?, ?, ?, ?, 'taken', datetime('now'))
    ON CONFLICT(reminder_id, scheduled_date, scheduled_time) DO UPDATE SET
      status = 'taken',
      snoozed_until = NULL,
      action_at = datetime('now')
  `).run(reminderId, req.patientId, date, time);

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_TAKEN',
    reminder: formatted,
    date,
    time,
  });

  res.json({ success: true, reminder: formatted });
});

// 6. POST /api/reminders/:id/skip (mark skipped)
app.post('/api/reminders/:id/skip', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const { date = getLocalDateString(), time = '08:00' } = req.body || {};

  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const meta = parseNotes(existing.notes);

  // If one-time reminder, automatically complete it
  if (meta.repeatMode === 'once') {
    db.prepare('UPDATE reminders SET is_done = 1 WHERE id = ?').run(reminderId);
  }

  // Record action in reminder_logs
  db.prepare(`
    INSERT INTO reminder_logs (reminder_id, patient_id, scheduled_date, scheduled_time, status, action_at)
    VALUES (?, ?, ?, ?, 'skipped', datetime('now'))
    ON CONFLICT(reminder_id, scheduled_date, scheduled_time) DO UPDATE SET
      status = 'skipped',
      snoozed_until = NULL,
      action_at = datetime('now')
  `).run(reminderId, req.patientId, date, time);

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_SKIPPED',
    reminder: formatted,
    date,
    time,
  });

  res.json({ success: true, reminder: formatted });
});

// 7. POST /api/reminders/:id/undo (undo taken or skipped)
app.post('/api/reminders/:id/undo', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const { date = getLocalDateString(), time = '08:00' } = req.body || {};

  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const meta = parseNotes(existing.notes);

  // If one-time reminder, unmark completed
  if (meta.repeatMode === 'once') {
    db.prepare('UPDATE reminders SET is_done = 0 WHERE id = ?').run(reminderId);
  }

  // Remove the log entry
  db.prepare(
    'DELETE FROM reminder_logs WHERE reminder_id = ? AND scheduled_date = ? AND scheduled_time = ?'
  ).run(reminderId, date, time);

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_UNDO',
    reminder: formatted,
    date,
    time,
  });

  res.json({ success: true, reminder: formatted });
});

// 8. POST /api/reminders/:id/snooze (snooze 10 minutes)
app.post('/api/reminders/:id/snooze', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const minutes = Number(req.body?.minutes || 10);
  const snoozeUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  const snoozedTime = req.body?.time || null;
  const snoozedDate = req.body?.date || null;

  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  const meta = parseNotes(existing.notes);
  meta.snoozeUntil = snoozeUntil;
  meta.snoozedTime = snoozedTime;
  meta.snoozedDate = snoozedDate;
  const encodedNotes = encodeNotes(meta);
  db.prepare('UPDATE reminders SET notes = ? WHERE id = ?').run(encodedNotes, reminderId);

  // Clear notifiedCache entries for this reminder so it can ring again when snooze expires
  for (const key of Array.from(notifiedCache)) {
    if (key.startsWith(`${reminderId}_`)) {
      notifiedCache.delete(key);
    }
  }

  const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(reminderId);
  const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(reminderId);
  const formatted = formatReminder(updatedRow, logs);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_SNOOZED',
    reminder: formatted,
    snoozeUntil,
    minutes,
  });

  res.json({ success: true, reminder: formatted, snoozeUntil });
});

// 9. DELETE /api/reminders/:id
app.delete('/api/reminders/:id', requireAuth, (req, res) => {
  const reminderId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM reminders WHERE id = ? AND patient_id = ?').get(reminderId, req.patientId);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Reminder not found.' });
  }

  db.prepare('DELETE FROM reminder_logs WHERE reminder_id = ?').run(reminderId);
  db.prepare('DELETE FROM reminders WHERE id = ?').run(reminderId);

  broadcastToPatient(req.patientId, {
    type: 'REMINDER_DELETED',
    reminderId,
  });

  res.json({ success: true, reminderId });
});

// 10. GET /api/reminders/health
app.get('/api/reminders/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Medication Reminders Service (Node.js)',
    connections: clientsMap.size,
    timestamp: new Date().toISOString(),
  });
});

// CREATE HTTP & WEBSOCKET SERVER
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

// Store active WebSocket connections by patientId: Map<patientId, Set<WebSocket>>
const clientsMap = new Map();

// Authenticate the WebSocket upgrade before accepting the connection.
server.on('upgrade', (req, socket, head) => {
  let url;

  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    socket.destroy();
    return;
  }

  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }

  const patientId = verifyReminderTicket(url.searchParams.get('ticket'));
  if (!patientId) {
    socket.write('HTTP/1.1 401 Unauthorized\\r\\nConnection: close\\r\\n\\r\\n');
    socket.destroy();
    return;
  }

  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
  if (!patient) {
    socket.write('HTTP/1.1 401 Unauthorized\\r\\nConnection: close\\r\\n\\r\\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.authenticatedPatientId = patientId;
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  const authenticatedPatientId = ws.authenticatedPatientId;
  registerClient(authenticatedPatientId, ws);

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());
      if (data.type === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
      }
    } catch {
      // Ignore invalid JSON messages.
    }
  });

  ws.on('close', () => {
    if (authenticatedPatientId && clientsMap.has(authenticatedPatientId)) {
      const set = clientsMap.get(authenticatedPatientId);
      set.delete(ws);
      if (set.size === 0) clientsMap.delete(authenticatedPatientId);
    }
  });

  ws.on('error', (err) => {
    console.error('[WebSocket Error]', err.message);
  });
});

function registerClient(patientId, ws) {
  if (!clientsMap.has(patientId)) {
    clientsMap.set(patientId, new Set());
  }
  clientsMap.get(patientId).add(ws);
  console.log(`[WebSocket] Patient ${patientId} connected. Active sockets: ${clientsMap.get(patientId).size}`);
}

function broadcastToPatient(patientId, payload) {
  const set = clientsMap.get(patientId);
  if (!set || set.size === 0) return;
  const raw = JSON.stringify(payload);
  for (const client of set) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  }
}

// DUE REMINDER TICKER
// Checks every 5 seconds if any reminder is due right now
const notifiedCache = new Set(); // Key: `${reminderId}_${date}_${time}`

function checkDueReminders() {
  try {
    const now = new Date();
    const dateStr = getLocalDateString(now);
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = `${hours}:${minutes}`;
    const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][now.getDay()];

    const activeReminders = db.prepare('SELECT * FROM reminders WHERE is_done = 0').all();

    for (const row of activeReminders) {
      const meta = parseNotes(row.notes);
      if (!meta.enabled) continue;

      // Check date bounds
      const startDate = meta.startDate || String(row.due_at || '').slice(0, 10);
      if (dateStr < startDate) continue;
      if (meta.endDate && dateStr > meta.endDate) continue;

      // Check repeat mode
      if (meta.repeatMode === 'once' && dateStr !== startDate) continue;
      if (meta.repeatMode === 'specific') {
        if (!Array.isArray(meta.specificDays) || !meta.specificDays.includes(weekday)) continue;
      }

      const times = (meta.times && meta.times.length)
        ? meta.times
        : [String(row.due_at || '').slice(11, 16)].filter(Boolean);

      // Check snooze
      if (meta.snoozeUntil) {
        const snoozeDateObj = new Date(meta.snoozeUntil);
        if (snoozeDateObj > now) {
          continue;
        }
        const snoozeDiffMs = now.getTime() - snoozeDateObj.getTime();
        const snoozeKey = meta.snoozeUntil;
        const targetTime = meta.snoozedTime || times[0] || currentTimeStr;
        const targetDate = meta.snoozedDate || dateStr;

        // Clear snooze fields in DB so it doesn't loop every 5 seconds
        meta.snoozeUntil = null;
        meta.snoozedTime = null;
        meta.snoozedDate = null;
        db.prepare('UPDATE reminders SET notes = ? WHERE id = ?').run(encodeNotes(meta), row.id);

        if (snoozeDiffMs >= 0 && snoozeDiffMs <= 2 * 60 * 1000) {
          const cacheKey = `${row.id}_${targetDate}_${targetTime}_snooze_${snoozeKey}`;
          if (!notifiedCache.has(cacheKey)) {
            const log = db.prepare(
              'SELECT status FROM reminder_logs WHERE reminder_id = ? AND scheduled_date = ? AND scheduled_time = ?'
            ).get(row.id, targetDate, targetTime);

            if (!log || (log.status !== 'taken' && log.status !== 'skipped')) {
              notifiedCache.add(cacheKey);
              setTimeout(() => notifiedCache.delete(cacheKey), 15 * 60 * 1000);

              const updatedRow = db.prepare('SELECT * FROM reminders WHERE id = ?').get(row.id);
              const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(row.id);
              const formatted = formatReminder(updatedRow, logs);

              console.log(`[Snoozed Reminder] Re-triggering notification for Patient ${row.patient_id}: ${row.title} (snoozed from ${targetTime})`);
              broadcastToPatient(row.patient_id, {
                type: 'REMINDER_DUE',
                reminder: formatted,
                date: targetDate,
                time: targetTime,
                title: row.title,
                dosage: meta.dosage,
                category: meta.category,
                snoozeKey,
              });
            }
          }
        }
        continue;
      }

      for (const time of times) {
        const [th, tm] = time.split(':').map(Number);
        const [ch, cm] = [now.getHours(), now.getMinutes()];
        const diffMinutes = (ch * 60 + cm) - (th * 60 + tm);

        // Due if within current minute or past 2 minutes of the scheduled day
        if (diffMinutes >= 0 && diffMinutes <= 2) {
          const cacheKey = `${row.id}_${dateStr}_${time}`;
          if (notifiedCache.has(cacheKey)) continue;

          // Check if already taken or skipped in reminder_logs
          const log = db.prepare(
            'SELECT status FROM reminder_logs WHERE reminder_id = ? AND scheduled_date = ? AND scheduled_time = ?'
          ).get(row.id, dateStr, time);

          if (log && (log.status === 'taken' || log.status === 'skipped')) {
            continue;
          }

          notifiedCache.add(cacheKey);

          // Keep in cache for 15 minutes so it doesn't repeatedly ring during the due window
          setTimeout(() => notifiedCache.delete(cacheKey), 15 * 60 * 1000);

          const logs = db.prepare('SELECT * FROM reminder_logs WHERE reminder_id = ?').all(row.id);
          const formatted = formatReminder(row, logs);

          console.log(`[Due Reminder] Triggering notification for Patient ${row.patient_id}: ${row.title} at ${time}`);
          broadcastToPatient(row.patient_id, {
            type: 'REMINDER_DUE',
            reminder: formatted,
            date: dateStr,
            time,
            title: row.title,
            dosage: meta.dosage,
            category: meta.category,
          });
        }
      }
    }
  } catch (err) {
    console.error('[Reminder Ticker Error]', err);
  }
}

setInterval(checkDueReminders, 5000);

server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` Medication Reminders Node.js Service`);
  console.log(` REST API:   http://localhost:${PORT}/api/reminders`);
  console.log(` WebSocket:  ws://localhost:${PORT}/ws`);
  console.log(` Database:   ${DB_PATH}`);
  console.log(`=======================================================`);
});

const fs = require('fs');
const path = require('path');

const dbPath = process.env.QUALITY_LOOP_DB_PATH || path.join(__dirname, '..', 'data', 'quality-loop.json');
const dataDir = path.dirname(dbPath);

function ensureDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function load() {
  try {
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf8');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') return data;
    } else {
      // Auto-create missing file with empty defaults
      const defaults = { manuals: {}, highlights: {} };
      ensureDir();
      try { fs.writeFileSync(dbPath, JSON.stringify(defaults, null, 2), 'utf8'); } catch (_) {}
      return defaults;
    }
  } catch (e) {
    console.warn('[qualityLoopStore] load failed:', e.message);
  }
  return { manuals: {}, highlights: {} };
}

function save(data) {
  ensureDir();
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
}

function getManual(monthKey) {
  const db = load();
  return db.manuals[monthKey] || null;
}

function setManual(monthKey, payload) {
  const db = load();
  if (!db.manuals) db.manuals = {};
  db.manuals[monthKey] = {
    value: payload.value ?? null,
    note: payload.note || '',
    updatedAt: new Date().toISOString(),
    updatedBy: payload.updatedBy || null,
  };
  if (payload.highlight) {
    if (!db.highlights) db.highlights = {};
    db.highlights[monthKey] = payload.highlight;
  }
  save(db);
  return db.manuals[monthKey];
}

function getHighlight(monthKey) {
  const db = load();
  return (db.highlights && db.highlights[monthKey]) || null;
}

function setHighlight(monthKey, text) {
  const db = load();
  if (!db.highlights) db.highlights = {};
  db.highlights[monthKey] = text;
  save(db);
  return text;
}

function listManuals() {
  const db = load();
  return db.manuals || {};
}

module.exports = { load, save, getManual, setManual, getHighlight, setHighlight, listManuals, dbPath };

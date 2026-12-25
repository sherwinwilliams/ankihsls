const SQL_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.13.0/sql-wasm.js';
const SQL_WASM = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.13.0/sql-wasm.wasm';
const FZSTD_URL = 'https://esm.sh/fzstd@0.1.1?bundle';
const JSZIP_URL = 'https://esm.sh/jszip@3.10.1?bundle';
let sqlitePromise;

async function sqlite() {
  if (!sqlitePromise) sqlitePromise = (async () => {
    if (!window.initSqlJs) await new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = SQL_SRC; script.onload = resolve; script.onerror = () => reject(new Error('Không tải được bộ đọc SQLite. Hãy kiểm tra internet rồi thử lại.')); document.head.append(script);
    });
    return window.initSqlJs({ locateFile: () => SQL_WASM });
  })();
  return sqlitePromise;
}
function rows(db, sql) {
  const result = db.exec(sql);
  if (!result.length) return [];
  return result.flatMap(block => block.values.map(values => Object.fromEntries(block.columns.map((name, i) => [name, values[i]]))));
}
function parseLegacy(db) {
  const raw = rows(db, 'SELECT models, decks FROM col LIMIT 1')[0];
  if (!raw?.models) throw new Error('File APKG không có bảng model/deck hợp lệ.');
  const models = JSON.parse(raw.models), decks = JSON.parse(raw.decks);
  const fieldsByModel = new Map(Object.values(models).map(m => [Number(m.id), m.flds.map(f => f.name)]));
  return extractRecords(db, Object.values(decks).map(d => ({ id: Number(d.id), name: d.name })), fieldsByModel);
}
function parseModern(db) {
  const tables = new Set(rows(db, "SELECT name FROM sqlite_master WHERE type='table'").map(x => x.name));
  if (!tables.has('notetypes') || !tables.has('fields') || !tables.has('decks')) return parseLegacy(db);
  const decks = rows(db, 'SELECT id, name FROM decks');
  const fieldsByModel = new Map();
  for (const f of rows(db, 'SELECT ntid, ord, name FROM fields ORDER BY ntid, ord')) {
    const key = Number(f.ntid); if (!fieldsByModel.has(key)) fieldsByModel.set(key, []); fieldsByModel.get(key)[Number(f.ord)] = f.name;
  }
  return extractRecords(db, decks.map(d => ({ id: Number(d.id), name: d.name })), fieldsByModel);
}
function extractRecords(db, decks, fieldsByModel) {
  const deckMap = new Map(decks.map(d => [Number(d.id), d.name]));
  const notes = rows(db, 'SELECT id, mid, tags, flds FROM notes');
  const cards = rows(db, 'SELECT id, nid, did, ord, type, queue, due, ivl, reps, lapses, factor, data FROM cards');
  const history = rows(db, 'SELECT id, cid, ease, ivl, lastIvl, time, type FROM revlog');
  const logMap = new Map();
  for (const log of history) { const cid = String(log.cid); if (!logMap.has(cid)) logMap.set(cid, []); logMap.get(cid).push({ id: String(log.id), rating: Number(log.ease), interval: Number(log.ivl), previousInterval: Number(log.lastIvl), timeMs: Number(log.time), type: Number(log.type), imported: true }); }
  const noteMap = new Map(notes.map(n => [String(n.id), n]));
  const records = cards.map(card => {
    const note = noteMap.get(String(card.nid)); if (!note) return null;
    const names = fieldsByModel.get(Number(note.mid)) || [];
    const values = String(note.flds ?? '').split('\x1f');
    const fields = {};
    names.forEach((name, i) => { fields[name] = values[i] ?? ''; });
    const logs = logMap.get(String(card.id)) || [];
    return { sourceCardId: String(card.id), sourceNoteId: String(note.id), sourceModelId: String(note.mid), sourceDeckId: String(card.did), deckName: deckMap.get(Number(card.did)) || 'Default', fields, tags: String(note.tags || '').trim().split(/\s+/).filter(Boolean), legacy: { type: Number(card.type), queue: Number(card.queue), due: Number(card.due), interval: Number(card.ivl), repetitions: Number(card.reps), lapses: Number(card.lapses), factor: Number(card.factor), data: card.data || '' }, importedHistory: logs, importedReviewCount: logs.length };
  }).filter(Boolean);
  if (!records.length && notes.length) throw new Error('Có note nhưng không tìm thấy card. Kiểm tra cấu trúc gói Anki.');
  return { records, deckNames: [...new Set(records.map(r => r.deckName))], counts: { notes: notes.length, cards: cards.length, reviewLogs: history.length }, noteTypes: [...new Set(notes.map(n => Number(n.mid)))].map(id => ({ id, fields: fieldsByModel.get(id) || [] })) };
}
export async function importApkg(file, onProgress = () => {}) {
  if (!file || !file.name.toLowerCase().endsWith('.apkg')) throw new Error('Hãy chọn file có đuôi .apkg.');
  if (file.size > 250 * 1024 * 1024) throw new Error('File quá lớn để xử lý an toàn trên trình duyệt (giới hạn 250 MB).');
  onProgress('Đọc file Anki…');
  const [zipModule, zstdModule] = await Promise.all([import(JSZIP_URL), import(FZSTD_URL)]);
  const JSZip = zipModule.default || zipModule;
  const zip = await JSZip.loadAsync(file);
  const modern = zip.file('collection.anki21b');
  const regular = zip.file('collection.anki2');
  if (!modern && !regular) throw new Error('Không tìm thấy collection.anki21b hoặc collection.anki2 trong gói.');
  let bytes;
  if (modern) {
    onProgress('Giải nén Zstandard…');
    try { bytes = zstdModule.decompress(new Uint8Array(await modern.async('arraybuffer'))); }
    catch { throw new Error('Không giải nén được collection.anki21b. File có thể bị hỏng hoặc dùng biến thể Zstandard không hỗ trợ.'); }
  } else bytes = new Uint8Array(await regular.async('arraybuffer'));
  onProgress('Đọc note, card và lịch sử ôn…');
  const SQL = await sqlite();
  let db;
  try { db = new SQL.Database(bytes); const result = modern ? parseModern(db) : parseLegacy(db); result.sourceFileName = file.name; result.packageVersion = modern ? 'Anki 21b' : 'Anki 2'; return result; }
  catch (error) { if (error instanceof Error && error.message) throw error; throw new Error('Không đọc được cơ sở dữ liệu trong APKG.'); }
  finally { db?.close(); }
}
export function parseCsvText(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) { if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); if (row.some(x => x !== '')) rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('CSV có dấu nháy kép chưa đóng.');
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); if (row.some(x => x !== '')) rows.push(row); }
  if (rows.length < 2) throw new Error('CSV cần có hàng tiêu đề và ít nhất một dòng thẻ.');
  const headers = rows[0].map((h, i) => h.trim() || `Column ${i + 1}`);
  return { headers, rows: rows.slice(1).map((cells, i) => ({ line: i + 2, values: Object.fromEntries(headers.map((h, n) => [h, cells[n] ?? ''])) })) };
}
export function normalizeHeader(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
export function autoMap(headers) {
  const aliases = { id: ['id', 'noteid'], question: ['question', 'front', 'cauhoi'], optiona: ['optiona', 'option_a', 'a'], optionb: ['optionb', 'option_b', 'b'], optionc: ['optionc', 'option_c', 'c'], optiond: ['optiond', 'option_d', 'd'], correctans: ['correctanswer', 'correct_answer', 'correctans', 'answer', 'back'], explain: ['explanation', 'explain'], status: ['status'] };
  const out = {}; for (const [field, names] of Object.entries(aliases)) out[field] = headers.find(h => names.includes(normalizeHeader(h))) || '';
  return out;
}


const DB_NAME = 'anki-hsls-v1';
let connection;

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không đọc được cơ sở dữ liệu trong trình duyệt.'));
  });
}
export async function openStore() {
  if (connection) return connection;
  connection = await new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      const decks = db.createObjectStore('decks', { keyPath: 'id' });
      decks.createIndex('name', 'name', { unique: false });
      const cards = db.createObjectStore('cards', { keyPath: 'id' });
      cards.createIndex('deckId', 'deckId', { unique: false });
      cards.createIndex('dueAt', 'dueAt', { unique: false });
      cards.createIndex('srsStatus', 'srsStatus', { unique: false });
      const reviews = db.createObjectStore('reviews', { keyPath: 'id' });
      reviews.createIndex('cardId', 'cardId', { unique: false });
      reviews.createIndex('deckId', 'deckId', { unique: false });
      reviews.createIndex('reviewedAt', 'reviewedAt', { unique: false });
      db.createObjectStore('settings', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Đóng tab cũ của ứng dụng rồi tải lại trang để cập nhật cơ sở dữ liệu.'));
  });
  return connection;
}
export async function all(table) { return request((await openStore()).transaction(table).objectStore(table).getAll()); }
export async function get(table, id) { return request((await openStore()).transaction(table).objectStore(table).get(id)); }
export async function put(table, value) {
  const tx = (await openStore()).transaction(table, 'readwrite');
  tx.objectStore(table).put(value);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}
export async function remove(table, id) {
  const tx = (await openStore()).transaction(table, 'readwrite'); tx.objectStore(table).delete(id);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}
export async function saveImport(deck, cards, reviews = []) {
  const db = await openStore(); const tx = db.transaction(['decks', 'cards', 'reviews'], 'readwrite');
  tx.objectStore('decks').put(deck);
  const cs = tx.objectStore('cards'); for (const card of cards) cs.put(card);
  const rs = tx.objectStore('reviews'); for (const review of reviews) rs.put(review);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}
export async function saveImportBatch({ deck, cards }) { return saveImport(deck, cards); }
export async function deleteDeck(deckId) {
  const db = await openStore();
  const cards = await byIndex('cards', 'deckId', deckId);
  const tx = db.transaction(['decks', 'cards', 'reviews'], 'readwrite');
  const cardStore = tx.objectStore('cards'); const reviewStore = tx.objectStore('reviews');
  for (const card of cards) { cardStore.delete(card.id); reviewStore.index('cardId').openCursor(card.id).onsuccess = e => { const cursor = e.target.result; if (cursor) { cursor.delete(); cursor.continue(); } }; }
  tx.objectStore('decks').delete(deckId);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}
export async function byIndex(table, index, value) { return request((await openStore()).transaction(table).objectStore(table).index(index).getAll(value)); }
export async function setting(key, fallback) { return (await get('settings', key))?.value ?? fallback; }
export async function saveSetting(key, value) { return put('settings', { key, value }); }
export async function replaceBackup(data) {
  const db = await openStore(); const tx = db.transaction(['decks', 'cards', 'reviews', 'settings'], 'readwrite');
  for (const name of ['decks', 'cards', 'reviews', 'settings']) tx.objectStore(name).clear();
  for (const row of data.decks || []) tx.objectStore('decks').put(row);
  for (const row of data.cards || []) tx.objectStore('cards').put(row);
  for (const row of data.reviews || []) tx.objectStore('reviews').put(row);
  for (const row of data.settings || []) tx.objectStore('settings').put(row);
  return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}


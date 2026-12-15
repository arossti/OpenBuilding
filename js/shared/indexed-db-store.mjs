// indexed-db-store.mjs
// Shared IndexedDB persistence for cross-tab workflows. Take Off, Eh! writes
// projects + PDF blobs; OBJECTIVE's Trust (js/objective/pdf-bridge-import.mjs)
// reads them to bring a take-off's areas and openings into the model on screen.
// One origin = one database; both apps open the same instance and see the same records.
//
// Two object stores:
//   - parser-projects: { uuid, pdfFileName, pdfPageCount, projectJson, updatedAt }
//       Full Take Off ProjectStore JSON, indexed by uuid.
//   - parser-pdfs:     { uuid, blob }
//       The original PDF bytes so a returning user doesn't re-drop the file.
// A browser that opened the site before 2026-12-15 also holds two EPD stores
// (epd-pending-changes, epd-committed-patches), the deleted EPD-Parser's and
// Database page's: nothing reads them, and DB_VERSION stays 3, so no upgrade runs.
//
// All calls are Promises. Errors bubble; callers handle (typically by falling
// back to cold-start behaviour — IndexedDB isn't load-bearing for the happy
// path, it's session persistence.

const DB_NAME = "openbuilding";
// The store's name until 2026-11-25. On first open its records are copied
// into DB_NAME and it is deleted (migrateLegacy below); drop this constant
// and the migration once every browser that used it has opened the site.
const LEGACY_DB_NAME = ["bfca", "openbuilding"].join("-");
const DB_VERSION = 3;
const STORE_PROJECTS = "parser-projects";
const STORE_PDFS = "parser-pdfs";

let _dbPromise = null;

function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB not available in this environment"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "uuid" });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS, { keyPath: "uuid" });
      }
    };
    req.onsuccess = () => migrateLegacy(req.result).then(() => resolve(req.result), reject);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

// Copy every record of the legacy-named store into this one, once, then
// delete the legacy store. Existing records here win (put only what is absent).
async function migrateLegacy(db) {
  if (typeof indexedDB.databases !== "function") return;
  const names = (await indexedDB.databases()).map((d) => d.name);
  if (!names.includes(LEGACY_DB_NAME)) return;
  const legacy = await awaitReq(indexedDB.open(LEGACY_DB_NAME));
  const stores = [...legacy.objectStoreNames].filter((n) => db.objectStoreNames.contains(n));
  for (const name of stores) {
    const rows = await awaitReq(legacy.transaction(name, "readonly").objectStore(name).getAll());
    const tx = db.transaction(name, "readwrite");
    const store = tx.objectStore(name);
    for (const row of rows) {
      const key = store.keyPath ? row[store.keyPath] : undefined;
      if (key === undefined || (await awaitReq(store.count(key))) === 0) store.put(row);
    }
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  }
  legacy.close();
  indexedDB.deleteDatabase(LEGACY_DB_NAME);
}

function awaitReq(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(storeName, mode) {
  const db = await openDB();
  return db.transaction(storeName, mode).objectStore(storeName);
}

export async function putProject(record) {
  if (!record || !record.uuid) throw new Error("putProject: record.uuid required");
  record.updatedAt = record.updatedAt || new Date().toISOString();
  const s = await store(STORE_PROJECTS, "readwrite");
  await awaitReq(s.put(record));
  return record;
}

export async function getProject(uuid) {
  const s = await store(STORE_PROJECTS, "readonly");
  return awaitReq(s.get(uuid));
}

export async function listProjects() {
  const s = await store(STORE_PROJECTS, "readonly");
  const all = (await awaitReq(s.getAll())) || [];
  // Newest first — consumers usually want the most recently-touched project.
  all.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  return all;
}

export async function deleteProject(uuid) {
  const p = await store(STORE_PROJECTS, "readwrite");
  await awaitReq(p.delete(uuid));
  const b = await store(STORE_PDFS, "readwrite");
  await awaitReq(b.delete(uuid));
}

export async function putPdfBytes(uuid, blob) {
  if (!uuid) throw new Error("putPdfBytes: uuid required");
  const s = await store(STORE_PDFS, "readwrite");
  await awaitReq(s.put({ uuid, blob }));
}

export async function getPdfBytes(uuid) {
  const s = await store(STORE_PDFS, "readonly");
  const rec = await awaitReq(s.get(uuid));
  return rec ? rec.blob : null;
}

export function generateUUID() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  // Non-cryptographic fallback — fine for local record keys where collision
  // probability across a single user's sessions is negligible.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * סביבת Google מדומה (גיליון, דרייב, מטמון, נעילה) שמריצה את apps-script/Code.gs עצמו ב-Node.
 * משמשת את בדיקות היחידה של השרת ואת בדיקות הדפדפן מקצה לקצה.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function fakeGoogle() {
  let n = 0;
  const id = () => 'id' + ++n;
  const props = new Map();
  const cache = new Map();
  const files = new Map();

  const makeSheet = (name) => {
    const sh = {
      name, data: [],
      setName(x) { this.name = x; }, setFrozenRows() {}, setRightToLeft() {},
      appendRow(r) { this.data.push([...r]); },
      deleteRow(i) { this.data.splice(i - 1, 1); },
      getLastRow() { return this.data.length; },
      getDataRange() { return { getValues: () => sh.data.map((r) => [...r]) }; },
      getRange(row, col, nr = 1, nc = 1) {
        const rng = {
          setNumberFormat: () => rng,
          setValues(v) { for (let i = 0; i < nr; i++) { sh.data[row - 1 + i] ??= []; for (let j = 0; j < nc; j++) sh.data[row - 1 + i][col - 1 + j] = v[i][j]; } },
          clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (sh.data[row - 1 + i]) sh.data[row - 1 + i][col - 1 + j] = ''; },
        };
        return rng;
      },
    };
    return sh;
  };
  const ss = {
    list: [], getId: () => 'SS', getUrl: () => 'url',
    getSheets() { return this.list; }, getSheetByName(nm) { return this.list.find((s) => s.name === nm) ?? null; },
    insertSheet(nm) { const s = makeSheet(nm); this.list.push(s); return s; },
  };
  files.set('SS', { moveTo() {} }); // הגיליון הוא גם קובץ בדרייב

  const makeFile = (name, content, mime = 'application/octet-stream') => {
    const f = {
      id: id(), name, content, mime, getId() { return this.id; }, getUrl: () => 'url', moveTo() {}, getSize() { return this.content.length; },
      setContent(c) { this.content = c; }, setTrashed(t) { this.trashed = t; },
      getBlob() { return { getDataAsString: () => f.content, getContentType: () => f.mime, getBytes: () => [] }; },
    };
    files.set(f.id, f); return f;
  };
  const makeFolder = (name) => {
    const kids = [];
    const fo = {
      id: id(), name, getId() { return this.id; }, getUrl: () => 'url',
      createFolder(nm) { const k = makeFolder(nm); kids.push(k); return k; },
      getFoldersByName(nm) { const hit = kids.filter((k) => k.name === nm); let i = 0; return { hasNext: () => i < hit.length, next: () => hit[i++] }; },
      createFile(a, content, mime) { const f = typeof a === 'string' ? makeFile(a, content, mime) : makeFile(a.name, a.data, a.mime); kids.push(f); return f; },
      getFilesByName(nm) { const hit = kids.filter((k) => k.name === nm && k.setContent && !k.trashed); let i = 0; return { hasNext: () => i < hit.length, next: () => hit[i++] }; },
    };
    files.set(fo.id, fo); return fo;
  };

  return {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), getProperties: () => Object.fromEntries(props) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k), putAll: (o) => Object.entries(o).forEach(([k, v]) => cache.set(k, v)), getAll: (ks) => Object.fromEntries(ks.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)])) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
    SpreadsheetApp: { create: () => { ss.list.push(makeSheet('Sheet1')); return ss; }, openById: () => ss },
    DriveApp: { createFolder: makeFolder, getFolderById: (i) => files.get(i), getFileById: (i) => files.get(i) },
    Utilities: {
      getUuid: () => 'abcdef12-3456-7890', base64Decode: (s) => s, base64Encode: () => '', formatDate: () => 'd',
      newBlob: (data, mime, name) => ({ data, mime, name }),
    },
    Logger: { log() {} },
    props, cache, ss, files,
  };
}

/** שרת מוכן: setup כבר רץ. post(req) מחזיר את תשובת doPost כאובייקט */
export function appsScriptServer() {
  const G = fakeGoogle();
  vm.createContext(G);
  vm.runInContext(readFileSync('apps-script/Code.gs', 'utf8'), G);
  G.setup();
  const post = (req) => JSON.parse(G.doPost({ postData: { contents: JSON.stringify(req) } }).s);
  return { G, post, token: () => G.props.get('TEACHER_TOKEN'), sheet: (name) => G.ss.getSheetByName(name) };
}

/**
 * בחירת האחסון לפי content/config.json:
 * - יש appsScriptUrl: שמירה בגיליון ובדרייב של המורה (RemoteAdapter), עם עותק מקומי ותור כשאין רשת.
 * - אין: שמירה בדפדפן בלבד (LocalAdapter). מתאים לבדיקות ולתצוגה מקדימה.
 * לבדיקות אפשר לעקוף את הכתובת ב-localStorage (cmp8:api). הערך local: שמירה בדפדפן בלבד, בלי שרת.
 */
import type { DataAdapter } from './adapter';
import { LocalAdapter } from './localAdapter';
import { RemoteAdapter, fetchTransport } from './remoteAdapter';
import config from '../../content/config.json';

let adapter: DataAdapter | null = null;

export function apiUrl(): string {
  let override = '';
  try { override = localStorage.getItem('cmp8:api') ?? ''; } catch { /* אין גישה לאחסון */ }
  if (override === 'local') return '';
  return override || (config as { appsScriptUrl?: string }).appsScriptUrl || '';
}

export function getAdapter(): DataAdapter {
  if (adapter) return adapter;
  const url = apiUrl();
  adapter = url ? new RemoteAdapter(fetchTransport(url)) : new LocalAdapter();
  return adapter;
}

/** לבדיקות: החלפת האחסון */
export function setAdapter(a: DataAdapter) { adapter = a; }

export * from './adapter';
export { LocalAdapter } from './localAdapter';
export { RemoteAdapter, fetchTransport, type SyncStatus, type Transport } from './remoteAdapter';
export { getCode, setCode } from './auth';

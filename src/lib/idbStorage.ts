const DB_NAME = 'quickbill_pro_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'records';

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openVaultDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openVaultDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    return false;
  }
}

export async function getVaultStorageEstimate(): Promise<{
  usedMb: number;
  quotaMb: number;
} | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return null;
    }
    const est = await navigator.storage.estimate();
    const usedMb = Math.round(((est.usage ?? 0) / (1024 * 1024)) * 100) / 100;
    const quotaMb = Math.round((est.quota ?? 0) / (1024 * 1024));
    return { usedMb, quotaMb };
  } catch {
    return null;
  }
}

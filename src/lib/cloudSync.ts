import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import { FIREBASE_CONFIG, isFirebaseConfigured } from '../config/firebase';
import type {
  InvoiceRecord,
  SavedCustomer,
  SavedProduct,
  ShopProfile,
} from '../types/invoice';
import type { PersistedAppData } from './storage';

export interface CloudUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export interface CloudSyncMetaDoc {
  shop: ShopProfile;
  products: SavedProduct[];
  customers: SavedCustomer[];
  licenseKey: string;
  months: string[];
  updatedAt: string;
  schemaVersion: 1;
}

export interface CloudSyncMonthDoc {
  month: string;
  invoices: InvoiceRecord[];
  updatedAt: string;
  schemaVersion: 1;
}

export interface CloudPullResult {
  shop: ShopProfile;
  products: SavedProduct[];
  customers: SavedCustomer[];
  invoices: InvoiceRecord[];
  licenseKey: string;
  updatedAt: string;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureFirebase(): { auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (!cachedApp) {
    cachedApp = getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }
  return { auth: cachedAuth, db: cachedDb };
}

/**
 * Recursively strips `undefined` properties because Firestore rejects undefined values.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Extracts a valid YYYY-MM bucket key from an invoice's issueDate or createdAt.
 */
export function getInvoiceMonthKey(invoice: Pick<InvoiceRecord, 'issueDate' | 'createdAt'>): string {
  const candidates = [invoice.issueDate, invoice.createdAt];
  for (const raw of candidates) {
    if (typeof raw === 'string' && /^\d{4}-(0[1-9]|1[0-2])/.test(raw)) {
      return raw.slice(0, 7);
    }
  }
  return new Date().toISOString().slice(0, 7);
}

/**
 * Groups invoices into monthly YYYY-MM buckets to stay well under Firestore's 1MB/doc limit
 * and minimize read/write operations on the free Spark plan.
 */
export function groupInvoicesByMonth(invoices: InvoiceRecord[]): Record<string, InvoiceRecord[]> {
  const buckets: Record<string, InvoiceRecord[]> = {};
  for (const inv of invoices) {
    const month = getInvoiceMonthKey(inv);
    if (!buckets[month]) buckets[month] = [];
    buckets[month].push(inv);
  }
  return buckets;
}

/**
 * Smart conflict-free merge of two invoice lists by `id`, keeping the newer `updatedAt`.
 */
export function mergeInvoicesById(
  local: InvoiceRecord[],
  remote: InvoiceRecord[],
): InvoiceRecord[] {
  const map = new Map<string, InvoiceRecord>();
  for (const inv of remote) {
    map.set(inv.id, inv);
  }
  for (const inv of local) {
    const existing = map.get(inv.id);
    if (!existing) {
      map.set(inv.id, inv);
    } else {
      const localTs = inv.updatedAt || inv.createdAt || '';
      const remoteTs = existing.updatedAt || existing.createdAt || '';
      if (localTs >= remoteTs) {
        map.set(inv.id, inv);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''),
  );
}

/**
 * Deduplicates catalog records (Products / Customers) by `id`, preferring local edits when colliding.
 */
export function mergeCatalogById<T extends { id: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remote) map.set(item.id, item);
  for (const item of local) map.set(item.id, item);
  return Array.from(map.values());
}

/**
 * Compresses large PNG/JPEG DataURLs (logos, signatures) before uploading to Firestore
 * so user sync storage stays tiny (~20-50KB) and never approaches the 1MB doc limit.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  maxWidth = 360,
  quality = 0.78,
): Promise<string> {
  if (!dataUrl || dataUrl.length < 40_000 || typeof document === 'undefined') {
    return dataUrl;
  }
  if (dataUrl.startsWith('data:image/svg+xml')) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/webp', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function subscribeCloudAuth(callback: (user: CloudUser | null) => void): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(fb.auth, (user) => {
    if (!user) {
      callback(null);
      return;
    }
    callback({
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? user.email ?? 'Tài khoản Google',
      photoURL: user.photoURL ?? '',
    });
  });
}

export async function signInWithGoogleCloud(): Promise<CloudUser> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Tính năng đồng bộ đám mây chưa được gắn cấu hình máy chủ.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fb.auth, provider);
  const u = cred.user;
  return {
    uid: u.uid,
    email: u.email ?? '',
    displayName: u.displayName ?? u.email ?? 'Tài khoản Google',
    photoURL: u.photoURL ?? '',
  };
}

export async function signOutCloud(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await signOut(fb.auth);
}

export async function pushDataToCloud(
  uid: string,
  data: PersistedAppData,
  licenseKey: string,
): Promise<{ updatedAt: string; monthCount: number; invoiceCount: number }> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Tính năng đồng bộ đám mây chưa được gắn cấu hình máy chủ.');
  }

  const nowIso = new Date().toISOString();
  const [compressedLogo, compressedSig] = await Promise.all([
    compressImageDataUrl(data.shop.logoDataUrl, 320, 0.8),
    compressImageDataUrl(data.shop.signatureDataUrl, 360, 0.78),
  ]);

  const cleanShop: ShopProfile = stripUndefinedDeep({
    ...data.shop,
    logoDataUrl: compressedLogo,
    signatureDataUrl: compressedSig,
  });

  // Compress customer acceptance signatures inside invoices to keep monthly docs compact
  const compactInvoices = await Promise.all(
    data.invoices.slice(0, 5000).map(async (inv) => {
      if (!inv.customerSignatureDataUrl) return stripUndefinedDeep(inv);
      const compactSig = await compressImageDataUrl(inv.customerSignatureDataUrl, 320, 0.72);
      return stripUndefinedDeep({ ...inv, customerSignatureDataUrl: compactSig });
    }),
  );

  const buckets = groupInvoicesByMonth(compactInvoices);
  const monthKeys = Object.keys(buckets).sort().slice(-120);

  // Write monthly buckets in parallel (strictly matching firestore.rules schema)
  await Promise.all(
    monthKeys.map((month) => {
      const monthDoc: CloudSyncMonthDoc = {
        month,
        invoices: buckets[month].slice(0, 500),
        updatedAt: nowIso,
        schemaVersion: 1,
      };
      return setDoc(doc(fb.db, 'users', uid, 'months', month), stripUndefinedDeep(monthDoc));
    }),
  );

  const metaDoc: CloudSyncMetaDoc = {
    shop: cleanShop,
    products: stripUndefinedDeep(data.products.slice(0, 500)),
    customers: stripUndefinedDeep(data.customers.slice(0, 500)),
    licenseKey: licenseKey.slice(0, 1024),
    months: monthKeys,
    updatedAt: nowIso,
    schemaVersion: 1,
  };

  await setDoc(doc(fb.db, 'users', uid, 'sync', 'meta'), stripUndefinedDeep(metaDoc));

  return {
    updatedAt: nowIso,
    monthCount: monthKeys.length,
    invoiceCount: compactInvoices.length,
  };
}

export async function pullDataFromCloud(uid: string): Promise<CloudPullResult | null> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error('Tính năng đồng bộ đám mây chưa được gắn cấu hình máy chủ.');
  }

  const metaSnap = await getDoc(doc(fb.db, 'users', uid, 'sync', 'meta'));
  if (!metaSnap.exists()) {
    return null;
  }

  const meta = metaSnap.data() as CloudSyncMetaDoc;
  const monthKeys = Array.isArray(meta.months)
    ? meta.months.filter((m) => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m))
    : [];

  const monthSnaps = await Promise.all(
    monthKeys.map((m) => getDoc(doc(fb.db, 'users', uid, 'months', m))),
  );

  const allInvoices: InvoiceRecord[] = [];
  for (const snap of monthSnaps) {
    if (snap.exists()) {
      const data = snap.data() as CloudSyncMonthDoc;
      if (Array.isArray(data.invoices)) {
        allInvoices.push(...data.invoices);
      }
    }
  }

  return {
    shop: meta.shop,
    products: Array.isArray(meta.products) ? meta.products : [],
    customers: Array.isArray(meta.customers) ? meta.customers : [],
    invoices: allInvoices,
    licenseKey: typeof meta.licenseKey === 'string' ? meta.licenseKey : '',
    updatedAt: meta.updatedAt || new Date().toISOString(),
  };
}

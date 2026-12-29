import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js';
import { getAuth, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';

const LOCAL_FB_CFG_KEY = 'my_exam_tracker_firebase_cfg_v1';

let firebaseApp = null;
let firebaseAuth = null;
let firestoreDb = null;

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(LOCAL_FB_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
    }
  } catch (_) {}
  return null;
}

export function saveFirebaseConfigLocally(cfg) {
  try {
    if (!cfg || !cfg.apiKey) {
      localStorage.removeItem(LOCAL_FB_CFG_KEY);
    } else {
      localStorage.setItem(LOCAL_FB_CFG_KEY, JSON.stringify(cfg));
    }
  } catch (_) {}
}

export async function resolveFirebaseConfig() {
  if (window.__FIREBASE_CONFIG__ && window.__FIREBASE_CONFIG__.apiKey) {
    return window.__FIREBASE_CONFIG__;
  }
  try {
    const res = await fetch('/api/firebase-config');
    if (res.ok) {
      const data = await res.json();
      if (data?.configured && data?.config?.apiKey) {
        return data.config;
      }
    }
  } catch (_) {}
  return getSavedFirebaseConfig();
}

export async function initFirebase(explicitConfig = null) {
  const config = explicitConfig || (await resolveFirebaseConfig());
  if (!config || !config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    return { configured: false, app: null, auth: null, db: null };
  }

  try {
    firebaseApp = getApps().length ? getApp() : initializeApp(config);
    firebaseAuth = getAuth(firebaseApp);
    await setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {});

    try {
      firestoreDb = initializeFirestore(firebaseApp, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      });
    } catch (_) {
      firestoreDb = getFirestore(firebaseApp);
    }

    return { configured: true, app: firebaseApp, auth: firebaseAuth, db: firestoreDb };
  } catch (err) {
    console.error('Firebase initialization failed:', err);
    return { configured: false, error: err.message, app: null, auth: null, db: null };
  }
}

export function getFirebaseInstances() {
  return { app: firebaseApp, auth: firebaseAuth, db: firestoreDb };
}

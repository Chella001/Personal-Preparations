import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  query,
  orderBy,
  limit
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';
import { getFirebaseInstances } from './firebaseConfig.js';

let syncListener = null;

export function onSyncStatusChange(cb) {
  syncListener = cb;
}

export function emitSyncStatus(status, detail = '') {
  if (typeof syncListener === 'function') {
    syncListener({ status, detail, at: new Date().toISOString() });
  }
}

export function getDb() {
  const { db } = getFirebaseInstances();
  if (!db) throw new Error('Cloud Firestore is not initialized.');
  return db;
}

export function userDocRef(uid, ...segments) {
  return doc(getDb(), 'users', uid, ...segments);
}

export function userColRef(uid, subcollection) {
  return collection(getDb(), 'users', uid, subcollection);
}

export async function safeSetDoc(ref, data, merge = true) {
  emitSyncStatus('saving');
  try {
    await setDoc(ref, { ...data, updatedAt: serverTimestamp() }, { merge });
    emitSyncStatus('saved');
    return { ok: true };
  } catch (err) {
    const offline = !navigator.onLine || err?.code === 'unavailable';
    emitSyncStatus(offline ? 'offline' : 'error', err?.message || 'Write failed');
    throw err;
  }
}

export {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  query,
  orderBy,
  limit
};

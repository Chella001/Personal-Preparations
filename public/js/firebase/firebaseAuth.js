import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js';
import { getFirebaseInstances } from './firebaseConfig.js';

export function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please log in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your credentials.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export async function registerWithEmail(fullName, email, password) {
  const { auth } = getFirebaseInstances();
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName) {
    await updateProfile(cred.user, { displayName: fullName }).catch(() => {});
  }
  await cred.user.getIdToken(true).catch(() => {});
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady().catch(() => {});
  }
  return cred.user;
}

export async function loginWithEmail(email, password) {
  const { auth } = getFirebaseInstances();
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  await cred.user.getIdToken(true).catch(() => {});
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady().catch(() => {});
  }
  return cred.user;
}

export async function loginWithGoogle() {
  const { auth } = getFirebaseInstances();
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function logoutFirebase() {
  const { auth } = getFirebaseInstances();
  if (!auth) return;
  await signOut(auth);
}

export async function resetPassword(email) {
  const { auth } = getFirebaseInstances();
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  await sendPasswordResetEmail(auth, email);
}

export function subscribeAuthState(callback) {
  const { auth } = getFirebaseInstances();
  if (!auth) return () => {};
  return onAuthStateChanged(auth, callback);
}

export async function getCurrentIdToken() {
  const { auth } = getFirebaseInstances();
  if (!auth || !auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}

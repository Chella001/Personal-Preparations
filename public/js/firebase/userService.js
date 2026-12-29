import {
  getDb,
  userDocRef,
  userColRef,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  serverTimestamp,
  emitSyncStatus,
  doc
} from './firestore.js';

export const EXAM_DOC_MAP = {
  RRB: 'rrb_ntpc_ug',
  RRB_GRAD: 'rrb_ntpc_graduate',
  IFoS: 'upsc_ifos_2027'
};

export function toExamDocId(code) {
  return EXAM_DOC_MAP[code] || null;
}

export function fromExamDocId(docId) {
  if (docId === 'rrb_ntpc_ug') return 'RRB';
  if (docId === 'rrb_ntpc_graduate') return 'RRB_GRAD';
  if (docId === 'upsc_ifos_2027') return 'IFoS';
  return null;
}

export async function loadUserProfileAndSelections(uid) {
  const db = getDb();
  const profileRef = doc(db, 'users', uid);
  const prefRef = userDocRef(uid, 'settings', 'preferences');
  const [profileSnap, prefSnap, selSnap, progSnap] = await Promise.all([
    getDoc(profileRef),
    getDoc(prefRef),
    getDocs(userColRef(uid, 'examSelections')),
    getDocs(userColRef(uid, 'examProgress'))
  ]);

  const selections = {};
  selSnap.forEach(d => {
    selections[d.id] = d.data();
  });

  const examProgress = {};
  progSnap.forEach(d => {
    examProgress[d.id] = d.data();
  });

  return {
    profile: profileSnap.exists() ? profileSnap.data() : null,
    preferences: prefSnap.exists() ? prefSnap.data() : null,
    selections,
    examProgress
  };
}

export async function upsertUserProfileOnAuth({ uid, fullName, email, pendingExams = [], isNewUser = false }) {
  const db = getDb();
  emitSyncStatus('saving');
  try {
    const profileRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(profileRef);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;

    const cleanPending = [...new Set(pendingExams.filter(x => x === 'RRB' || x === 'RRB_GRAD' || x === 'IFoS'))];
    const existingSelected = Array.isArray(existingData?.selectedExamIds)
      ? existingData.selectedExamIds
      : [];

    // Preserve existing user's saved exams; merge only if new exams were explicitly selected
    const finalExamCodes = existingData
      ? (cleanPending.length ? [...new Set([...existingSelected, ...cleanPending])] : existingSelected)
      : cleanPending;

    const batch = writeBatch(db);

    const profilePayload = {
      uid,
      fullName: fullName || existingData?.fullName || (email ? email.split('@')[0] : 'Aspirant'),
      email: email || existingData?.email || '',
      selectedExamIds: finalExamCodes,
      timezone: existingData?.timezone || 'Asia/Kolkata',
      accountStatus: existingData?.accountStatus || 'active',
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    if (!existingData || isNewUser) {
      profilePayload.createdAt = serverTimestamp();
    }

    batch.set(profileRef, profilePayload, { merge: true });

    for (const code of finalExamCodes) {
      const docId = toExamDocId(code);
      if (!docId) continue;
      batch.set(
        userDocRef(uid, 'examSelections', docId),
        {
          examCode: code,
          examId: docId,
          enabled: true,
          selectedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      batch.set(
        userDocRef(uid, 'examProgress', docId),
        {
          examCode: code,
          examId: docId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }

    await batch.commit();
    emitSyncStatus('saved');
    return { selectedExamIds: finalExamCodes, profile: profilePayload };
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveUserPreferences(uid, preferences) {
  const ref = userDocRef(uid, 'settings', 'preferences');
  emitSyncStatus('saving');
  try {
    await setDoc(ref, { ...preferences, updatedAt: serverTimestamp() }, { merge: true });
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

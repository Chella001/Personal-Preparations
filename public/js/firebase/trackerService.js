import {
  getDb,
  userDocRef,
  getDoc,
  setDoc,
  writeBatch,
  serverTimestamp,
  emitSyncStatus,
  doc
} from './firestore.js';

export async function saveErrorLogEntry(uid, entry) {
  const errorId = entry.id || `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = userDocRef(uid, 'errorLog', errorId);
  emitSyncStatus('saving');
  try {
    await setDoc(
      ref,
      {
        errorId,
        topic: entry.topic || '',
        mistakeCategory: entry.mistakeCategory || entry.reason || 'Conceptual Gap',
        rootCause: entry.rootCause || entry.note || '',
        previousAccuracy: Number(entry.previousAccuracy || 0),
        corrected: Boolean(entry.corrected),
        revisionDate: entry.revisionDate || null,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveRevisionTask(uid, task) {
  const revisionId = task.id || `rev_${Date.now()}`;
  const ref = userDocRef(uid, 'revisionTasks', revisionId);
  emitSyncStatus('saving');
  try {
    await setDoc(
      ref,
      {
        revisionId,
        topic: task.topic || task.topicName || '',
        examination: task.exam || task.examination || '',
        revisionNumber: Number(task.revisionNumber || 1),
        scheduledDate: task.scheduledDate || task.nextRevision || null,
        completedStatus: Boolean(task.completedStatus),
        revisionScore: task.revisionScore ?? null,
        nextRevisionDate: task.nextRevisionDate || null,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveDailyReport(uid, report) {
  const reportId = report.date || new Date().toISOString().slice(0, 10);
  const ref = userDocRef(uid, 'dailyReports', reportId);
  emitSyncStatus('saving');
  try {
    await setDoc(ref, { ...report, reportId, updatedAt: serverTimestamp() }, { merge: true });
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveAppStateSnapshot(uid, state) {
  const ref = userDocRef(uid, 'settings', 'appStateSnapshot');
  emitSyncStatus('saving');
  try {
    await setDoc(ref, { state, updatedAt: serverTimestamp() }, { merge: true });
    emitSyncStatus('saved');
    return { ok: true };
  } catch (err) {
    const offline = !navigator.onLine || err?.code === 'unavailable';
    emitSyncStatus(offline ? 'offline' : 'error', err?.message || 'Snapshot sync failed');
    return { ok: false, error: err?.message };
  }
}

export async function loadAppStateSnapshot(uid) {
  const ref = userDocRef(uid, 'settings', 'appStateSnapshot');
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data()?.state) {
    return snap.data().state;
  }
  return null;
}

export async function migrateLocalStateToFirestore(uid, localState) {
  const db = getDb();
  const markerRef = doc(db, 'users', uid, 'settings', 'migrationStatus');
  const markerSnap = await getDoc(markerRef);
  if (markerSnap.exists() && markerSnap.data()?.completed === true) {
    return { alreadyMigrated: true, counts: markerSnap.data().counts || {} };
  }

  emitSyncStatus('saving');
  const batch = writeBatch(db);
  const counts = {
    topics: 0,
    dailyReports: 0,
    mockTests: 0,
    errorLogs: 0
  };

  if (Array.isArray(localState?.syllabus)) {
    for (const t of localState.syllabus.slice(0, 200)) {
      if (t.status !== 'Not Started' || (t.checklist && t.checklist.some(c => c.done))) {
        batch.set(
          userDocRef(uid, 'topicProgress', t.id),
          {
            topicId: t.id,
            topicName: t.name,
            examId: t.exam === 'RRB' ? 'rrb_ntpc_ug' : t.exam === 'RRB_GRAD' ? 'rrb_ntpc_graduate' : 'upsc_ifos_2027',
            subjectName: t.subject,
            status: t.status,
            checklist: t.checklist || [],
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );
        counts.topics++;
      }
    }
  }

  if (Array.isArray(localState?.dailyLogs)) {
    for (const log of localState.dailyLogs.slice(-60)) {
      if (log.date) {
        batch.set(
          userDocRef(uid, 'dailyReports', log.date),
          { ...log, reportId: log.date, updatedAt: serverTimestamp() },
          { merge: true }
        );
        counts.dailyReports++;
      }
    }
  }

  if (Array.isArray(localState?.mockTests)) {
    for (const m of localState.mockTests.slice(-50)) {
      const id = m.id || `mock_${Date.now()}_${counts.mockTests}`;
      batch.set(
        userDocRef(uid, 'mockTests', id),
        { ...m, mockId: id, updatedAt: serverTimestamp() },
        { merge: true }
      );
      counts.mockTests++;
    }
  }

  if (Array.isArray(localState?.errorLog)) {
    for (const e of localState.errorLog.slice(-100)) {
      const id = e.id || `err_${Date.now()}_${counts.errorLogs}`;
      batch.set(
        userDocRef(uid, 'errorLog', id),
        { ...e, errorId: id, updatedAt: serverTimestamp() },
        { merge: true }
      );
      counts.errorLogs++;
    }
  }

  batch.set(userDocRef(uid, 'settings', 'appStateSnapshot'), {
    state: localState,
    updatedAt: serverTimestamp()
  });

  batch.set(markerRef, {
    completed: true,
    migratedAt: serverTimestamp(),
    counts
  });

  await batch.commit();
  emitSyncStatus('saved');
  return { alreadyMigrated: false, counts };
}

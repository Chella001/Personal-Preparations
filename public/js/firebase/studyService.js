import {
  getDb,
  userDocRef,
  userColRef,
  getDocs,
  setDoc,
  writeBatch,
  serverTimestamp,
  emitSyncStatus
} from './firestore.js';

export async function saveTopicProgress(uid, topic) {
  const ref = userDocRef(uid, 'topicProgress', topic.id);
  emitSyncStatus('saving');
  try {
    const checklist = Array.isArray(topic.checklist) ? topic.checklist : [];
    const checklistCompleted = checklist.filter(c => c.done).length;
    const attempted = Number(topic.questionsAttempted || 0);
    const correct = Number(topic.correctAnswers || 0);
    const accuracyPercentage = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    await setDoc(
      ref,
      {
        topicId: topic.id,
        topicName: topic.name,
        examId: topic.exam === 'RRB' ? 'rrb_ntpc_ug' : topic.exam === 'RRB_GRAD' ? 'rrb_ntpc_graduate' : 'upsc_ifos_2027',
        subjectName: topic.subject,
        status: topic.status || 'Not Started',
        checklistCompleted,
        checklistTotal: checklist.length,
        checklist,
        questionsAttempted: attempted,
        correctAnswers: correct,
        wrongAnswers: Number(topic.wrongAnswers || 0),
        skippedAnswers: Number(topic.skippedAnswers || 0),
        accuracyPercentage,
        masteryStatus: topic.masteryStatus || (topic.isWeak ? 'Weak' : topic.isStrong ? 'Strong' : 'Learning'),
        lastStudiedAt: topic.lastStudied || null,
        nextRevisionAt: topic.nextRevision || null,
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

export async function saveStudySession(uid, session) {
  const sessionId = session.id || `sess_${Date.now()}`;
  const ref = userDocRef(uid, 'studySessions', sessionId);
  emitSyncStatus('saving');
  try {
    await setDoc(
      ref,
      {
        sessionId,
        examId: session.examId || 'both',
        subject: session.subject || 'General',
        topicsStudied: session.topicsStudied || [],
        startTime: session.startTime || null,
        endTime: session.endTime || new Date().toISOString(),
        durationMinutes: Number(session.durationMinutes || 0),
        questionsAttempted: Number(session.questionsAttempted || 0),
        accuracyPercentage: Number(session.accuracyPercentage || 0),
        completionStatus: session.completionStatus || 'completed',
        notes: session.notes || '',
        createdAt: serverTimestamp()
      },
      { merge: true }
    );
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveQuestionAttemptsBatch(uid, attempts) {
  if (!Array.isArray(attempts) || !attempts.length) return;
  const db = getDb();
  emitSyncStatus('saving');
  try {
    const batch = writeBatch(db);
    for (const att of attempts) {
      const attemptId = att.attemptId || `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      batch.set(
        userDocRef(uid, 'questionAttempts', attemptId),
        {
          attemptId,
          examId: att.examId || '',
          topicId: att.topicId || '',
          questionReference: att.questionReference || '',
          selectedAnswer: att.selectedAnswer ?? null,
          correctAnswer: att.correctAnswer ?? null,
          isCorrect: Boolean(att.isCorrect),
          timeTaken: Number(att.timeTaken || 0),
          mistakeCategory: att.mistakeCategory || '',
          confidenceLevel: att.confidenceLevel || 'medium',
          attemptedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
    await batch.commit();
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function saveMockTestResult(uid, mock) {
  const mockId = mock.id || `mock_${Date.now()}`;
  const ref = userDocRef(uid, 'mockTests', mockId);
  emitSyncStatus('saving');
  try {
    await setDoc(
      ref,
      {
        mockId,
        examId: mock.exam === 'RRB' ? 'rrb_ntpc_ug' : mock.exam === 'RRB_GRAD' ? 'rrb_ntpc_graduate' : 'upsc_ifos_2027',
        examinationStage: mock.stage || '',
        totalQuestions: Number(mock.total || 0),
        correct: Number(mock.correct || 0),
        wrong: Number(mock.wrong || 0),
        skipped: Number(mock.skipped || 0),
        marks: Number(mock.marks || 0),
        accuracy: Number(mock.accuracy || 0),
        timeTaken: Number(mock.timeTaken || 0),
        subjectWisePerformance: mock.subjectWisePerformance || {},
        weakTopics: mock.weakTopics || [],
        strongTopics: mock.strongTopics || [],
        completedAt: serverTimestamp()
      },
      { merge: true }
    );
    emitSyncStatus('saved');
  } catch (err) {
    emitSyncStatus(!navigator.onLine ? 'offline' : 'error', err?.message);
    throw err;
  }
}

export async function loadCollectionDocs(uid, subcollection) {
  const snap = await getDocs(userColRef(uid, subcollection));
  const items = [];
  snap.forEach(d => items.push({ id: d.id, ...d.data() }));
  return items;
}

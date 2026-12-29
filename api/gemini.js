import { GoogleGenAI } from '@google/genai';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// Initialize Firebase Admin SDK once when server-side credentials are configured
function getFirebaseAdminAuth() {
  const existingApps = getApps();
  if (!existingApps.length) {
    const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY
      ? process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
      : undefined;

    if (projectId && clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey
        })
      });
    } else {
      return null;
    }
  }
  return getAuth();
}

// Simple per-user rate limiter (30 requests / 60 seconds)
const rateMap = new Map();
function checkRateLimit(key) {
  const now = Date.now();
  const windowMs = 60_000;
  const maxReq = 30;
  const entry = rateMap.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  rateMap.set(key, entry);
  return entry.count <= maxReq;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  let userKey = req.headers['x-forwarded-for'] || 'anon';
  const adminAuth = getFirebaseAdminAuth();
  if (adminAuth) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing Firebase Authentication token' });
    }
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      userKey = decoded.uid;
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired Firebase Authentication token' });
    }
  }

  if (!checkRateLimit(userKey)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' });
  }

  try {
    const { prompt, systemInstruction, model } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash',
      contents: prompt,
      config: systemInstruction ? { systemInstruction } : undefined
    });
    return res.status(200).json({ text: response.text, syncedAt: new Date().toISOString() });
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Gemini API request failed' });
  }
}

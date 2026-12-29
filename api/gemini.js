import { GoogleGenAI } from '@google/genai';

// Verify Firebase Authentication ID token via Firebase Identity Toolkit REST API
// (avoids firebase-admin -> jwks-rsa -> jose ERR_REQUIRE_ESM on Vercel Node.js runtime)
async function verifyFirebaseIdToken(idToken) {
  const apiKey = process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) return null; // Skip token check only if Firebase Web API key is not configured

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  );
  if (!resp.ok) {
    throw new Error('Invalid or expired Firebase Authentication token');
  }
  const data = await resp.json();
  const user = data?.users?.[0];
  if (!user?.localId) {
    throw new Error('Invalid Firebase user');
  }
  return user.localId;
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
  const firebaseApiKey = process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (firebaseApiKey) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing Firebase Authentication token' });
    }
    try {
      userKey = await verifyFirebaseIdToken(token);
    } catch (err) {
      return res.status(401).json({ error: err.message || 'Invalid or expired Firebase Authentication token' });
    }
  }

  if (!checkRateLimit(userKey)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before trying again.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' });
  }

  try {
    const { prompt, systemInstruction, model, useGrounding } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const effectiveModel = !model || model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : model;
    const config = {};
    if (systemInstruction) config.systemInstruction = systemInstruction;
    if (useGrounding) config.tools = [{ googleSearch: {} }];

    const response = await ai.models.generateContent({
      model: effectiveModel,
      contents: prompt,
      config: Object.keys(config).length ? config : undefined
    });
    const groundingMetadata = response?.candidates?.[0]?.groundingMetadata || null;
    return res.status(200).json({ text: response.text, groundingMetadata, syncedAt: new Date().toISOString() });
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Gemini API request failed' });
  }
}

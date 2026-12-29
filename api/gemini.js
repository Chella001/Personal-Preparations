import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Validate Supabase Auth JWT when SUPABASE_URL is configured
  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (token) {
      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
      const { error } = await sb.auth.getUser(token);
      if (error) return res.status(401).json({ error: 'Invalid authentication token' });
    }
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

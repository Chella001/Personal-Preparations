# Production Hosting Guide — My Exam Preparation Tracker (Vercel + Supabase + Gemini)

## 1. Supabase Authentication & Database Setup
1. Create a free project at https://supabase.com.
2. Open **SQL Editor** and run `supabase/schema.sql` (creates `study_profiles` with strict Row-Level Security so users can never access another user's data).
3. Under **Authentication -> Providers**, enable **Email** (and optionally **Google OAuth**).
4. Under **Authentication -> URL Configuration**, add your Vercel HTTPS URL to **Site URL** and **Redirect URLs**.
5. Copy your **Project URL** and **Anon / Publishable Key**.

## 2. Deploy to Vercel (Public HTTPS URL + Server-Side Gemini API)
1. Install Vercel CLI (`npm i -g vercel`) or import this folder into GitHub + https://vercel.com.
2. Add Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY` (from https://aistudio.google.com/apikey — stays strictly server-side)
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
3. Run `vercel --prod` to receive your live public HTTPS URL (supports custom domains later).
4. Open the live URL, connect your Supabase URL & Anon Key on the Login screen, and set Gemini Server Proxy URL in Settings to `https://<your-vercel-domain>/api/gemini`.

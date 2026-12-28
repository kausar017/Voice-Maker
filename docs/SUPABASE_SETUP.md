# Voice-Maker account setup (Supabase)

Accounts, cloud history, reviews and Most Popular User Voices run on
[Supabase](https://supabase.com) (free plan is enough to start). The client
defaults to the production Voice-Maker project (its publishable key is
public-safe; row-level security protects the data), so accounts work on the
live site without hosting env vars. Set the two public values below only to
point at a different Supabase project.

## 1. Create the Supabase project (about 3 minutes)

1. Go to https://supabase.com and sign in (GitHub or email).
2. Click **New project**. Name it `voice-maker`, choose a strong database
   password (save it in your password manager — the app never needs it),
   pick the region closest to your users, and create the project.
3. Wait until the project finishes setting up.

## 2. Create the tables

1. In the left menu open **SQL Editor**, then **New query**.
2. Open `supabase/schema.sql` from this repository, copy the whole file,
   paste it into the editor, and click **Run**.
3. You should see "Success. No rows returned". This creates the profiles,
   generations, reviews and likes tables, their security rules, and the
   private `voices` storage bucket for audio files.

## 3. Copy the two public values

1. Open **Project Settings → API** (in newer dashboards: **Settings → API
   Keys**).
2. Copy the **Project URL** (looks like
   `https://abcdefgh.supabase.co`).
3. Copy the **anon / public** key. This key is safe to put in the website;
   the database security rules protect the data. Never use the
   `service_role` key in the website.

## 4. Give the values to the website

The site reads two build-time variables:

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### If the site stays on Netlify

1. Open the Netlify project → **Project configuration → Environment
   variables** → **Add a variable**, and add both variables above.
2. Redeploy the site (Deploys → Trigger deploy) so the new values are
   baked into the build.

Note: the current live site (`voicemacker`) belongs to another Netlify
team, and your account only has deploy-view access there — you may not be
able to open its environment variables. If that screen is blocked, use
Vercel below instead; it also removes the "Powered by Netlify" badge.

### Alternative: move the site to your own Vercel (recommended)

1. Go to https://vercel.com, sign in with GitHub, and **Import** the
   `kausar017/Voice-Maker` repository.
2. Framework preset: **Vite**. Build command `npm run build`, output
   directory `dist`.
3. Add environment variables: `GEMINI_API_KEY` (your existing key),
   `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. The `/api/*` functions in `netlify/functions` are Netlify
   functions; on Vercel they need to be moved to `api/` serverless
   functions — ask your developer/agent to do that migration before
   switching the public link.

## 5. Email confirmation settings

1. In Supabase open **Authentication → Providers → Email**.
2. Keep **Confirm email** on if you want verified addresses (new users get
   a confirmation email), or turn it off for instant sign-up during
   testing.
3. In **Authentication → URL Configuration**, set **Site URL** to your
   live site URL and add `https://your-site/app` to **Redirect URLs**.

## 6. Optional: Google sign-in

The "Continue with Google" button is already wired in the app. To enable
it:

1. In Google Cloud Console create an OAuth client (Web application) and
   add the redirect URI Supabase shows you.
2. In Supabase open **Authentication → Providers → Google**, paste the
   Google Client ID and Client Secret, and enable it.

Until this is done, the Google button shows a friendly "not available
yet" message and email sign-in works normally.

## 7. Check it works

1. Open the live site, click **Create free account**, and sign up.
2. Create a voice in the studio — it should appear in **History** as
   Private.
3. Switch it to **Public**, then open the home page: it can now appear in
   **Most Popular User Voices**.
4. Sign out and create voices as a guest: after 3, the studio asks you to
   sign in.

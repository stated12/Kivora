# Kivora setup (phone-friendly)

1. **GitHub**: create a new repo `kivora`. Upload `kivora-stage1-FULL.zip` to the repo root. The workflow in `.github/workflows/unpack.yml` unzips it (first upload: add the workflow file by hand via the web editor, then upload zips).
2. **Supabase**: use a new project (or the Jamva one; tables are prefixed `kv_`). SQL editor: paste and run `supabase/01_kivora.sql`. Auth > URL config: set Site URL to your Kivora domain and add `/auth/callback` and `/reset` to redirect URLs.
3. **Vercel**: import the repo as a new project. Environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only, never prefix with NEXT_PUBLIC)
   - `ADMIN_EMAILS` (comma separated, your admin email)
   - `CRON_SECRET` (any long random string)
   - `NEXT_PUBLIC_SHOW_IMAGE_PROMPTS=1` (optional, shows image prompts)
4. Register with the admin email, open `/admin`. Register a test agency, upload a verification file in Organisation settings, then verify it in `/admin/orgs`. Only then can it publish.
4b. Simplest: run supabase/00_kivora_ALL.sql once (it contains 01 and 02, safe to re-run). Do not run 02 alone on a fresh project.
5. Generate images per `docs/IMAGE_PROMPTS.md`.

Not built yet: interviews, offers, messaging, agency client mandates, Razorpay payments, phone OTP, email/SMS/WhatsApp alerts.

Payment-gateway pages (Razorpay approval): /terms, /privacy, /refunds, /shipping, /contact, /pricing. Fill NEXT_PUBLIC_BUSINESS_NAME, NEXT_PUBLIC_SUPPORT_EMAIL, NEXT_PUBLIC_SUPPORT_PHONE, NEXT_PUBLIC_BUSINESS_ADDRESS in Vercel with your real details, and have the legal pages reviewed.

## Admin access (no password in code)
Set ADMIN_EMAILS to the admin email in Vercel. Register on /register with that email and a NEW private password of your choice, then open /admin. Passwords are never stored in the code or in Vercel.

## Real jobs
Admin > Imports > "Sync real listings from a licensed feed". Needs ADZUNA_APP_ID and ADZUNA_APP_KEY (free keys at developer.adzuna.com). Read Adzuna's terms and keep the "Jobs by Adzuna" credit. India first (up to 500 per sync), then other countries. Never add made-up jobs.

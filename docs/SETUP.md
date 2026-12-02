# Kivora setup (phone-friendly)

1. **GitHub**: create a new repo `kivora`. Upload `kivora-stage1-FULL.zip` to the repo root. The workflow in `.github/workflows/unpack.yml` unzips it (first upload: add the workflow file by hand via the web editor, then upload zips).
2. **Supabase**: use a new project (or the Jamva one; tables are prefixed `kv_`). SQL editor: paste and run `supabase/01_kivora.sql`. Auth > URL config: set Site URL to your Kivora domain and add `/auth/callback` and `/reset` to redirect URLs.
3. **Vercel**: import the repo as a new project. Environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only, never prefix with NEXT_PUBLIC)
   - `ADMIN_EMAILS` (comma separated, your admin email)
   - `CRON_SECRET` (any long random string)
   - `NEXT_PUBLIC_SHOW_IMAGE_PROMPTS=1` (optional, shows image prompts)
4. Register with the admin email, open `/admin`. Register a test agency, upload a verification file in Organisation settings, then verify it in `/admin/orgs`. Only then can it publish.
4b. Run supabase/02_global.sql after 01 (global fields, import records, demo isolation).
5. Generate images per `docs/IMAGE_PROMPTS.md`.

Not built yet: interviews, offers, messaging, agency client mandates, Razorpay payments, phone OTP, email/SMS/WhatsApp alerts.

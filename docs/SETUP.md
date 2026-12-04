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

## Payments (Razorpay)
1. Vercel env vars: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET. Redeploy after adding.
2. Run the updated `00_kivora_ALL.sql` in Supabase first (adds orders, invoices, webhook log; safe to re-run).
3. Razorpay Dashboard > Settings > Webhooks > Add: URL `https://YOUR-DOMAIN/api/razorpay/webhook`, same secret as RAZORPAY_WEBHOOK_SECRET, events: payment.captured, order.paid, payment.failed, refund.processed.
4. Test first with Test-mode keys and a small payment; check /admin/payments and the invoice.
5. In /admin/payments set GST (rate, GSTIN, legal name) before real customers pay. Take accountant advice.
6. Orders are in INR. International cards work only if enabled on your Razorpay account.
7. Refund in the Razorpay dashboard; the webhook removes unused posts automatically.

## Kivora Promote (advertising)
1. Run the updated `00_kivora_ALL.sql` (adds advertisers, campaigns, placements, ad events; creates the public `kv-ads` storage bucket for ad images). Safe to re-run. If the bucket step is skipped, create a PUBLIC bucket named `kv-ads` in Supabase Storage.
2. No new environment variables. Payments reuse the Razorpay keys and the same webhook.
3. Advertisers register at `/advertise/register` (no employer account needed). Admin reviews campaigns at `/admin/ads`, and sets placement prices and any discount there.
4. A campaign runs only when: payment verified (Razorpay signature + Razorpay API check, or webhook) AND an admin approved it AND today is within its dates (in its time zone) AND it is not paused, cancelled or refunded.
5. Placements: `jobs_top` (job search) and `home_banner` (homepage). Pricing is a fixed daily rate; CPM/CPC are not offered because they are not built.
6. Refunds: make them in the Razorpay dashboard; the refund webhook stops the campaign and marks it refunded.
7. Test in Razorpay test mode: register as an advertiser, create a campaign, pay, approve it in /admin/ads, then check an ad appears on /jobs.

## Messages and interviews
Run `08_messaging.sql` (or the full `00_kivora_ALL.sql`). Each application gets a conversation at `/messages/<application id>` visible only to the candidate and members of the hiring organisation. Employers can propose an interview (video link, phone or address, time zone aware) once a candidate is shortlisted; candidates confirm or decline. Messages switch off when an application is rejected, withdrawn, no-show or the offer is declined. Messages are not emailed: users are notified in-app.

## Job alerts, invitations, response rate
Run `09_growth.sql` (or the full `00_kivora_ALL.sql`). Candidates save searches from /jobs and see new matches at /candidate/alerts (not emailed yet). Verified employers search visible candidates at /org/candidates and invite them to apply to a live job (15 invites/day); no contact details or CVs are revealed. A "responded to X% within 7 days" line appears on job and company pages only when an employer has 5+ applications older than 7 days.

## Agency desk
Run `10_agency.sql` (or the full `00_kivora_ALL.sql`). Agencies manage clients and mandates at /org/agency. Representing a candidate needs the candidate's consent (they accept at /candidate/agencies and can withdraw anytime, which also withdraws that agency's live submissions). Submissions need a verified agency, an active mandate and accepted consent. Duplicate protection: one live submission per candidate per client name (normalised) across ALL agencies, enforced by a unique database index. Clients are matched by company name only, so two spellings of the same company can slip past; review disputes manually.

## Email (Brevo)
Run `11_email.sql`. In Vercel add: BREVO_API_KEY (an API key v3 from Brevo > SMTP & API > API Keys, NOT an SMTP key), EMAIL_FROM (a sender address verified in Brevo, ideally on your authenticated domain), EMAIL_FROM_NAME, CRON_SECRET (any long random string; Vercel Cron sends it automatically). Redeploy. Emails go out for messages, application updates, interview proposals, invitations, agency requests and campaign reviews, plus one daily job-alert digest at 09:00 IST. Caps: 250 emails/day overall (EMAIL_DAILY_CAP) and 8/day per person. Every email has an unsubscribe link; users can also switch emails on/off at /notifications. Failures never block the action: in-app notifications always work. Check delivery in Brevo's logs and in table kv_email_log.
Alternative provider: set RESEND_API_KEY instead of BREVO_API_KEY (Resend free tier is 3,000/month, 100/day) and keep EMAIL_FROM on a domain verified in Resend.


## Patch 22: Local Services, Press, advertiser types, claims and view statistics
1. Run `supabase/00_kivora_ALL.sql` (or just `12_claims_stats.sql` then `13_local_press.sql`) in the Supabase SQL editor. Safe to re-run. It also creates the public `kv-portfolio` storage bucket for provider work photos; if that step is skipped create a PUBLIC bucket named `kv-portfolio`.
2. **Local Services** (`/local`) is free for everyone. The database refuses any fee: `kv_settings` key `local` cannot hold a non-zero fee, and `kv_orders.kind` can only be `posts`, `campaign` or `press`.
3. **Enquiry desk and managed listings**: in Admin > Local Services you see customer enquiries (call them, connect, mark contacted). Add real professionals (with their permission) one by one or paste up to 100 lines, then upload their work photos. Managed listings send enquiries to Kivora instead of to the professional. The page shows how many listings each service has (goal 5+).
4. **Press** (`/press`): plans, benefits and coupons live in Admin > Press. Prices in the SQL are only starting values. Rejecting a paid release refunds it through the Razorpay API automatically (the admin sees if the refund failed).
5. **Advertising**: new placements `ls_home`, `ls_list`, `ls_provider`, `press_list`; target Local Services categories in the campaign form; advertisers pick a category (institution, course creator, brand, tools, finance, property, local business...).
6. **Bulk verification** of employers in Admin > Organisations. **Claim flow** for imported companies in Admin > Claims. **Job view statistics** on each job's employer page.
7. Chat inside a Local Services request refreshes every few seconds; there is no extra service to set up.

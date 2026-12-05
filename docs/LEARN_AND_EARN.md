# Kivora Learn & Earn: what is built, what is not

Branding: "In association with Orivana Nari Shakti. Inspired by and under the guidance of Dr. Kiran Bedi." (components/LearnBrand.tsx, shown on /learn). Get written permission for this wording and the photo.

## Built (not yet tested in a browser or with live services)
- /learn hub, /learn/courses (search, filters, pagination), course pages with labels (free/paid, certificate, hosting), official-link redirect with click count.
- 17 official sources registered with their terms notes (SWAYAM, SWAYAM Plus, Skill India Digital Hub, NPTEL, Microsoft Learn, Google Skillshop, Google Cloud Skills Boost, Cisco, IBM SkillsBuild, AWS, HubSpot, Trailhead, freeCodeCamp, Khan Academy, DIKSHA, HP LIFE).
- Automatic sync: Microsoft Learn only (documented public catalogue API; written to the documented format, check the first sync result in Admin > Learn & Earn > Sources). Every other source: CSV import from official catalogue pages (Admin > Import).
- Daily link checker (cron /api/cron/learn). 3 failures in a row hides a course as "stale".
- Kivora-hosted courses by approved providers: lessons, quiz, certificate issued only after every lesson is done and the quiz passed (tested in the database). Provider can revoke.
- External credentials: learner submits with proof; shows as self-reported until an admin accepts the proof.
- Public verification page /learn/verify/CODE (private credentials show as not found), public profile /learn/p/slug, all learner-controlled.
- Skills with evidence levels, job matching with skill gaps (never blocks applying), mentors (free sessions, admin review, "credentials checked" mark by admin), freelance projects (proposals, milestones; no escrow claimed), business resources (official links, last-reviewed date), employer talent search (opt-in only, invitations, no contact details), admin centre with audit log.

## Not built / limits
- No courses are invented. The catalogue is empty until you run Microsoft Learn sync and import CSVs.
- Only Microsoft Learn has an automatic feed. Other sources need official feeds or partner access; none was assumed.
- Not built: plagiarism review and appeals, timed tests, file submissions and rubrics, provider-confirmed completion for external courses, PDF certificates and QR images (verification URL exists), paid mentor sessions, in-app messaging for projects, saved employer searches and hiring pipeline, translations, notification preference screen for Learn alerts, learner-data deletion screen.
- Mentor sessions are free only (database enforces fee 0).

## Activate
1. Supabase SQL editor, run in order: 14_press_images.sql, 15_learn_a.sql, 15_learn_b.sql, 16_local_fix.sql.
2. Storage: buckets kv-press and kv-learn are created by the SQL (public). Confirm in Storage.
3. Upload the zip contents to GitHub, Vercel redeploys. CRON_SECRET must already be set.
4. Admin > Learn & Earn > Sources > Microsoft Learn > Sync now. Then Import courses from official catalogues you have checked the terms of.
5. Approve providers, mentors and projects in the admin tabs.

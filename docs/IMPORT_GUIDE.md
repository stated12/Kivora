# Importing genuine job listings

Admin > Imports. Paste a CSV (max 200 rows per import). Header row:

employer_name,title,country,city,state,category,employment_type,work_mode,description,requirements,experience_level,salary_min,salary_max,currency,salary_period,published_date,deadline,status,timezone,language,source_name,source_url,apply_url,employer_website

Rules enforced by the system (rows that break them are rejected and listed):
- Real publication date (YYYY-MM-DD, not in the future). It is kept as the listing date.
- source_name, source_url and apply_url are mandatory. The same source_url cannot be imported twice.
- Imported jobs never collect applications inside Kivora. The button sends candidates to apply_url and says so.
- deadline in the past, or status closed/filled/expired, means the job is NOT shown as live.
- Salary only if given, always with its own currency. Nothing is converted.
- Employers created by import are marked "not claimed" and "unverified". Use "Mark source checked" after you have opened the source yourself.
- Only import what you are allowed to republish (employer permission, public-sector feeds, licensed partners). Do not copy from sites whose terms forbid it.
- Category must be one of the category slugs in Admin or Find jobs (e.g. the 20 seeded ones).
Never add demo data to the live list. Demo rows (source_type=demo) are excluded from search, pages and sitemap by the database itself.

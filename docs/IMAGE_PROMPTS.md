# Kivora image slots

Drop a generated file into `public/images/` with the exact name below (`.jpg`, `.webp` or `.png`). Until then a placeholder shows.
To see each prompt on the placeholder, set env `NEXT_PUBLIC_SHOW_IMAGE_PROMPTS=1` (remove before launch).
No readable text, logos or real people's likenesses in any image.

| File name | Where | Ratio | Prompt |
|---|---|---|---|
| hero-main | Home hero | 4:3 | Warm, realistic photo of a small shop owner and a young job seeker shaking hands at the shop counter in an neighbourhood market, natural daylight, smiling, authentic Indian setting, shallow depth of field, no text or logos, navy and orange accents |
| market-street | Home, empty-jobs state | 16:9 | Wide realistic morning scene of a busy market street with shopkeepers opening up and commuters passing, warm light, no readable signage, navy and orange tones |
| for-candidates | Home card | 16:9 | A young woman checking job matches on her phone at a bus stop in an Indian city, natural light, candid, no readable screen text |
| for-employers | Home card | 16:9 | A restaurant or workshop owner reviewing applicants on a tablet at a counter in India, warm natural light, candid, no readable text |
| for-agencies | Home card | 16:9 | A small team of recruiters collaborating around a laptop in a bright Indian office, candid, diverse, no readable text |
| hire-hero | /hire | 4:3 | Realistic photo of a small-business owner interviewing a candidate across a desk in a bright Indian office, friendly, natural light, no text, navy and orange accents |
| agency-hero | /agencies | 4:3 | Two recruiters reviewing a candidate shortlist on a laptop together in a modern Indian office, collaborative, natural light, no readable text, navy and orange accents |

## Illustrations
The site now ships with original vector illustrations (components/Art.tsx) as the default picture for every slot, so no slot looks empty. A real photo placed in `public/images/<name>.jpg` replaces the illustration automatically. New slot: `for-pros` (an electrician smiling beside a toolbox at a customer's home doorway in India, natural light, candid, no readable text).

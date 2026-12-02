/** Global helpers: countries, currencies, time zones, money and dates. Nothing here assumes a home country. */
const ISO2 = "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const regionNames = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
const currencyNames = (() => { try { return new Intl.DisplayNames(["en"], { type: "currency" }); } catch { return null; } })();
export const COUNTRIES: [string, string][] = ISO2.map((c): [string, string] => [c, (regionNames?.of(c) as string) || c]).sort((a, b) => a[1].localeCompare(b[1]));
export const countryName = (c?: string | null) => (c ? (regionNames?.of(c.toUpperCase()) as string) || c : "");
export const flag = (c: string) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 127397 + ch.charCodeAt(0))) : "");
export const isCountry = (c: string) => ISO2.includes(c);
const FALLBACK_CUR = ["USD", "EUR", "GBP", "INR", "AED", "AUD", "CAD", "SGD", "JPY", "CNY", "CHF", "ZAR", "NGN", "KES", "BRL", "MXN", "SAR", "IDR", "PHP", "PKR", "BDT", "LKR", "NPR", "MYR", "THB", "VND", "KRW", "TRY", "EGP", "NZD", "SEK", "NOK", "DKK", "PLN"];
export const CURRENCIES: [string, string][] = (() => { let codes: string[] = FALLBACK_CUR; try { const v = (Intl as any).supportedValuesOf?.("currency"); if (Array.isArray(v) && v.length) codes = v; } catch {} return codes.map((c): [string, string] => [c, `${c} - ${(currencyNames?.of(c) as string) || c}`]).sort((a, b) => a[0].localeCompare(b[0])); })();
export const isCurrency = (c: string) => /^[A-Z]{3}$/.test(c) && CURRENCIES.some((x) => x[0] === c);
export const TIMEZONES: string[] = (() => { try { const v = (Intl as any).supportedValuesOf?.("timeZone"); if (Array.isArray(v) && v.length) return v as string[]; } catch {} return ["UTC", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Africa/Lagos", "Africa/Nairobi"]; })();
export const isTimezone = (z: string) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return !!z; } catch { return false; } };
/** Number of decimal places the currency uses (JPY 0, USD 2, KWD 3). */
export const minorDigits = (cur: string) => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
export const toMinor = (amount: number | null, cur: string): number | null => (amount == null || amount < 0 ? null : Math.round(amount * 10 ** minorDigits(cur)));
export const fromMinor = (minor: number | null | undefined, cur: string): number | "" => (minor == null ? "" : minor / 10 ** minorDigits(cur));
/** Money in the job's own currency, never converted. */
export const money = (minor: number | null | undefined, cur: string | null | undefined) => { if (minor == null) return ""; const c = cur && /^[A-Z]{3}$/.test(cur) ? cur : null; if (!c) return String(minor); try { return new Intl.NumberFormat("en", { style: "currency", currency: c, maximumFractionDigits: minorDigits(c) }).format(minor / 10 ** minorDigits(c)); } catch { return `${c} ${minor / 100}`; } };
/** Date only, in the given zone (default UTC), so every viewer sees the same calendar day for a deadline. */
export const dayIn = (d: string | Date | null | undefined, tz = "UTC") => (d ? new Date(typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T12:00:00Z" : d).toLocaleDateString("en-GB", { timeZone: typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? "UTC" : isTimezone(tz) ? tz : "UTC", day: "numeric", month: "short", year: "numeric" }) : "");
/** Date and time with the zone named, e.g. "3 Dec 2026, 14:30 GMT+5:30". */
export const timeIn = (d: string | Date | null | undefined, tz = "UTC") => (d ? new Date(d).toLocaleString("en-GB", { timeZone: isTimezone(tz) ? tz : "UTC", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }) : "");
/** International phone number: optional +, 7 to 15 digits (E.164 length). Spaces, dashes, dots and brackets are stripped. */
export const normIntlPhone = (s: string) => { const t = s.trim().replace(/[\s().-]/g, ""); return t.startsWith("00") ? "+" + t.slice(2) : t; };
export const isIntlPhone = (s: string) => /^\+?[1-9]\d{6,14}$/.test(normIntlPhone(s));

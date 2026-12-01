import { createClient } from "@supabase/supabase-js";
import { requireEnv, supabaseService, supabaseUrl } from "./env";
// Server only (service-role key, never sent to the browser). Every table is prefixed kv_ so the app can share a Supabase project.
export type Row = Record<string, any>;
let client: any;
export function db(): any {
  if (client) return client;
  requireEnv();
  const base = createClient(supabaseUrl(), supabaseService(), { auth: { persistSession: false, autoRefreshToken: false } });
  client = new Proxy(base, {
    get(target: any, prop: string) {
      if (prop === "from") return (t: string) => target.from(t.startsWith("kv_") ? t : "kv_" + t);
      if (prop === "rpc") return (fn: string, args?: any) => target.rpc(fn.startsWith("kv_") ? fn : "kv_" + fn, args);
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return client;
}
export const PRIVATE_BUCKET = "kv-private";

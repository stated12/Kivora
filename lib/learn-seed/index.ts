import { A } from "./a"; import { B } from "./b"; import { C } from "./c"; import { D } from "./d";
import type { Seed } from "./types";
export const STARTER: Seed[] = [...A, ...B, ...C, ...D] as unknown as Seed[];

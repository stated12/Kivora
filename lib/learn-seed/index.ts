import { A } from "./a"; import { B } from "./b"; import { C } from "./c"; import { D } from "./d";
import { ADV1 } from "./adv1"; import { ADV2 } from "./adv2"; import { ADV3 } from "./adv3"; import { ADV4 } from "./adv4"; import { ADV5 } from "./adv5";
import type { Seed } from "./types";
export const STARTER: Seed[] = [...A, ...B, ...C, ...D, ...ADV1, ...ADV2, ...ADV3, ...ADV4, ...ADV5] as unknown as Seed[];

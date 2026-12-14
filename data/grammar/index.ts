// Every authored grammar point, in TBCL order: levels 1 and 1* (1–15), level 2
// (16–61) and level 2* (62–107).
import type { PointSrc } from "./dsl";
import { LEVEL_1 } from "./l1";
import { LEVEL_2A } from "./l2a";
import { LEVEL_2B } from "./l2b";
import { LEVEL_2C } from "./l2c";
import { LEVEL_2D } from "./l2d";

export const POINTS: PointSrc[] = [...LEVEL_1, ...LEVEL_2A, ...LEVEL_2B, ...LEVEL_2C, ...LEVEL_2D];

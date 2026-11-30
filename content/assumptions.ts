import type { AssumptionInput } from '@/lib/schema';
import atlas from './atlas.json';

/**
 * The assumption space: six axes, each holding the core atlas's primitives grouped by family,
 * the atlas instances (on the task axis), and the primitives generated from Mathlib and TorchLean.
 *
 * Generated from the core repo's atlas by `npm run sync:atlas` (scripts/sync-atlas.mjs).
 * Do not edit: change the cards in open-theory-org/open-theory/atlas and sync.
 */
export const ASSUMPTION_SPACE = atlas.assumptions as AssumptionInput[];

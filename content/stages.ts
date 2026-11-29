import type { Milestone, Stage } from '@/lib/schema';

/**
 * Research stages: the rows of the research matrix. Each stage studies a region of the task axis;
 * a result is placed in the most specific stage whose region contains its task assumption.
 * Prove T1–T5 for a stage, then use T6 to move outward.
 */
export const STAGES: Stage[] = [
  { id: 'S1', index: 1, name: 'Prime cyclic groups', region: 'task.alg.group.finite.abelian.cyclic.prime', state: 'active', goal: 'Complete T1–T5 for modular addition modulo a prime.' },
  { id: 'S2', index: 2, name: 'Cyclic groups', region: 'task.alg.group.finite.abelian.cyclic', state: 'next', goal: 'Remove primality; compose factors through the Chinese remainder theorem.' },
  { id: 'S3', index: 3, name: 'Abelian groups', region: 'task.alg.group.finite.abelian', state: 'planned', goal: 'Replace Fourier modes by characters of the dual group.' },
  { id: 'S4', index: 4, name: 'Finite groups', region: 'task.alg.group.finite', state: 'planned', goal: 'Replace characters by irreducible representations.' },
  { id: 'S5', index: 5, name: 'Algebraic structures', region: 'task.alg', state: 'planned', goal: 'Rings, fields and modules.' },
  { id: 'S6', index: 6, name: 'Geometric tasks', region: 'task.geometric', state: 'planned', goal: 'Metric, manifold and topological structure.' },
  { id: 'S7', index: 7, name: 'Compositional tasks', region: 'task.compositional', state: 'planned', goal: 'Guarantees for tasks built from simpler ones.' },
  { id: 'S*', index: 8, name: 'General learning problems', region: 'task', state: 'reference', goal: 'Classical anchors that hold without task-specific structure.' },
];

export const MILESTONES: Milestone[] = [
  {
    date: '2026-11',
    title: 'Framework fixed',
    detail: 'Two spaces: a six-axis assumption space and six permanent theorem families T1–T6. Instances are points; theorems cover regions.',
    done: true,
  },
  {
    date: '2026-11',
    title: 'Registry seeded',
    detail: 'Classical anchors for T2–T5 and the stage-1 targets for ℤ/pℤ registered with stable ids.',
    done: true,
  },
  {
    title: 'Lean core repository linked',
    detail: 'The core repo publishes formal status per registry id; the platform reads it at build time.',
    done: false,
  },
  {
    title: 'Stage 1 formal statements',
    detail: 'All stage-1 statements (T1–T5 for ℤ/pℤ) type-check in Lean, proofs may contain sorry.',
    done: false,
  },
  {
    title: 'Stage 1 complete',
    detail: 'T1–T5 proved for prime cyclic groups, with matching upper and lower bounds where possible.',
    done: false,
  },
];

import type { ProgrammeProblem } from '@/lib/schema';

/** Programme-level questions that are not single registry results. */
export const PROGRAMME_PROBLEMS: ProgrammeProblem[] = [
  {
    id: 'OP.001',
    title: 'A sufficient set of structural primitives',
    question: 'Is there a small set of structural primitives from which the learnability of a large class of tasks follows?',
    why: 'The space of structures is infinite. The programme is tractable only if results hold for structural principles (e.g. learning under group actions) rather than individual structures.',
    pillars: ['T6'],
    regions: ['task'],
  },
  {
    id: 'OP.002',
    title: 'Composition laws',
    question: 'When do T1–T5 guarantees for component tasks imply guarantees for their composition, and with what loss in constants?',
    why: 'Understanding two elementary problems does not automatically explain their composition; composition needs its own theorems.',
    pillars: ['T6'],
    regions: ['task.compositional'],
  },
  {
    id: 'OP.003',
    title: 'A systematic sampling taxonomy',
    question: 'What is the right classification of sampling structures (coverage, balance, arrangement, adaptivity), and how is it stated in Lean?',
    why: 'Task and population structure can reuse Mathlib directly; sampling structure has no unified formal treatment yet.',
    pillars: ['T1', 'T4', 'T5'],
    regions: ['sampling'],
  },
  {
    id: 'OP.004',
    title: 'Sharp lower bounds for a structured family',
    question: 'For which structured task family can we prove matching upper and lower bounds for gradient-trained networks?',
    why: 'A family is understood when upper bounds (T4) meet lower bounds (T5); qualitative explanations are not enough.',
    pillars: ['T4', 'T5'],
    regions: ['task.alg.group.finite.abelian.cyclic.prime'],
  },
  {
    id: 'OP.005',
    title: 'Library interoperability',
    question: 'How do the semantics of Mathlib structures, neural-network libraries such as TorchLean, and the OpenTheory ontology align?',
    why: 'The foundations largely exist; their integration does not. This is the main infrastructure risk of the formal backbone.',
    pillars: ['T2', 'T3'],
    regions: ['architecture', 'algorithm'],
  },
];

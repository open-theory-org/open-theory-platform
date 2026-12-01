import type { Axis, BridgeKind, Modality, Pillar } from '@/lib/schema';

export const PILLARS: { id: Pillar; name: string; question: string; target: string }[] = [
  {
    id: 'T1',
    name: 'Identifiability',
    question: 'What can be inferred from the observations?',
    target: String.raw`\{\mathsf D_n(\cdot\mid P):P\in\mathfrak P\}\ \text{distinguishes}\ K`,
  },
  {
    id: 'T2',
    name: 'Approximation',
    question: 'What can the architecture represent?',
    target: String.raw`\inf_{f\in\mathcal F}\big(R_P(f)-R_P^*\big)`,
  },
  {
    id: 'T3',
    name: 'Training',
    question: 'What does the optimizer output?',
    target: String.raw`\operatorname{Law}(U_{0:t}\mid S)`,
  },
  {
    id: 'T4',
    name: 'Statistics',
    question: 'What generalization guarantees hold?',
    target: String.raw`\Pr\big(R_P(f_t)-R_P^*\le\Phi\big)\ge1-\delta`,
  },
  {
    id: 'T5',
    name: 'Fundamental limits',
    question: 'What resources are necessary and sufficient?',
    target: String.raw`\inf_{\mathcal A\in\mathfrak A_b}\sup_{P\in\mathfrak P}\mathbb E[\mathcal E_t]`,
  },
  {
    id: 'T6',
    name: 'Universality',
    question: 'How do T1–T5 extend and compose across families?',
    target: String.raw`\text{T1–T5 on }\mathfrak L\ \Longrightarrow\ \text{T1–T5 on }\mathfrak L'\supseteq\mathfrak L`,
  },
];

/** The three modalities of the theorem space (core docs/atlas.md §3). */
export const MODALITIES: { id: Modality; name: string; meaning: string }[] = [
  { id: 'upper', name: 'Upper bounds', meaning: 'The quantity is controlled on the region: a guarantee. Holds on every subregion.' },
  { id: 'lower', name: 'Lower bounds', meaning: 'No method of the class does better on the region: a limit. Holds on every larger family.' },
  { id: 'universal', name: 'Universality', meaning: 'The quantity does not depend on the details of the region. Holds on every subregion.' },
  { id: 'exact', name: 'Exact', meaning: 'For one algorithm, the quantity is characterized on the region: a two-sided limit or an equality. Holds on every subregion.' },
];

/** The five kinds of bridge card (core docs/atlas.md §4), in the order they compose. */
export const BRIDGE_KINDS: { id: BridgeKind; name: string; meaning: string }[] = [
  { id: 'distance', name: 'Distances', meaning: 'How far two tasks, populations or sampling laws are, so a neighbourhood of a region is a region.' },
  { id: 'local-to-global', name: 'Local-to-global', meaning: 'If a local check rarely fails on a task, the task is near the region, within a constant.' },
  { id: 'tester', name: 'Testers', meaning: 'Draws estimate how often the check fails: accepting places the task near the region, with high probability.' },
  { id: 'transfer', name: 'Transfer', meaning: 'A theorem on a region holds on its neighbourhood, at a stated price.' },
  { id: 'limit', name: 'Limits', meaning: 'No test under its access model can locate the region.' },
];

export const AXES: { id: Axis; name: string; object: string; summary: string }[] = [
  { id: 'task', name: 'Task', object: String.raw`K(dy\mid x)`, summary: 'The target rule and its mathematical structure.' },
  { id: 'population', name: 'Population', object: String.raw`P_X(dx)`, summary: 'The distribution of inputs.' },
  { id: 'sampling', name: 'Sampling', object: String.raw`\mathsf D_n`, summary: 'How observations are acquired.' },
  { id: 'architecture', name: 'Architecture', object: String.raw`\mathcal F`, summary: 'The model class and its parameterization.' },
  { id: 'algorithm', name: 'Algorithm', object: String.raw`\mathcal A_t`, summary: 'Initialization, optimizer, regularization, compute.' },
  { id: 'objective', name: 'Objective', object: String.raw`\ell`, summary: 'What is optimized and how success is measured.' },
];

export const MASTER_GUARANTEE = String.raw`\Pr\big(\mathcal E_t\le\Phi\big)\ge1-\delta`;

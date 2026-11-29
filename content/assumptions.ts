import type { AssumptionInput } from '@/lib/schema';

/**
 * The assumption space: six axes, each refined by progressively stronger assumptions.
 *
 * Moving down a branch = stronger assumptions, narrower region.
 * Ids are the dotted key path, e.g. `task.alg.group.finite.abelian.cyclic`.
 * The catalogue is extensible: it is a proposed ontology, not a proven exhaustive one.
 * `mathlib` lists existing Mathlib declarations the assumption can be stated with.
 */
export const ASSUMPTION_SPACE: AssumptionInput[] = [
  {
    key: 'task',
    name: 'Task structure',
    summary: 'Properties of the input/output spaces, the target map and the target family.',
    children: [
      {
        key: 'alg',
        name: 'Algebraic',
        summary: 'Targets defined by algebraic operations.',
        children: [
          {
            key: 'group',
            name: 'Groups',
            mathlib: ['Group'],
            children: [
              {
                key: 'finite',
                name: 'Finite groups',
                mathlib: ['Group', 'Finite'],
                children: [
                  {
                    key: 'abelian',
                    name: 'Abelian groups',
                    mathlib: ['CommGroup'],
                    children: [
                      {
                        key: 'cyclic',
                        name: 'Cyclic groups',
                        mathlib: ['IsCyclic'],
                        children: [
                          {
                            key: 'prime',
                            name: 'Prime cyclic ℤ/pℤ',
                            summary: 'Unknown relabelling of the cyclic group of prime order p.',
                            mathlib: ['ZMod', 'Nat.Prime'],
                            children: [
                              {
                                key: 'modadd97',
                                name: 'Modular addition, p = 97',
                                summary: 'The standard grokking benchmark: (a, b) ↦ a + b mod 97.',
                                instance: true,
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  {
                    key: 'nonabelian',
                    name: 'Non-abelian groups',
                    children: [{ key: 'symmetric', name: 'Symmetric groups Sₙ', mathlib: ['Equiv.Perm'] }],
                  },
                ],
              },
              { key: 'lie', name: 'Continuous groups', summary: 'Lie groups and their actions.' },
            ],
          },
          { key: 'ring', name: 'Rings & fields', mathlib: ['Ring', 'Field'] },
          { key: 'module', name: 'Modules & vector spaces', mathlib: ['Module'] },
        ],
      },
      {
        key: 'relational',
        name: 'Relational',
        children: [
          { key: 'graph', name: 'Graphs', mathlib: ['SimpleGraph'] },
          { key: 'order', name: 'Orders', mathlib: ['PartialOrder'] },
          { key: 'equivalence', name: 'Equivalences', mathlib: ['Setoid'] },
        ],
      },
      {
        key: 'geometric',
        name: 'Geometric',
        children: [
          { key: 'metric', name: 'Metric structure', mathlib: ['MetricSpace'] },
          { key: 'manifold', name: 'Manifolds' },
          { key: 'topology', name: 'Topology', mathlib: ['TopologicalSpace'] },
          { key: 'separable', name: 'Linearly separable', summary: 'Labels realized by a halfspace with positive margin.' },
        ],
      },
      {
        key: 'analytic',
        name: 'Analytic',
        children: [
          { key: 'continuous', name: 'Continuous', mathlib: ['Continuous'] },
          { key: 'lipschitz', name: 'Lipschitz', mathlib: ['LipschitzWith'] },
          { key: 'smooth', name: 'Smooth', mathlib: ['ContDiff'] },
          { key: 'barron', name: 'Finite Barron norm', summary: 'Targets with $C_f=\\int\\|\\omega\\|\\,|\\hat f(\\omega)|\\,d\\omega<\\infty$.' },
          { key: 'local', name: 'Locality' },
        ],
      },
      {
        key: 'symmetric',
        name: 'Symmetric',
        children: [
          { key: 'invariant', name: 'Invariance', mathlib: ['MulAction'] },
          { key: 'equivariant', name: 'Equivariance', mathlib: ['MulAction'] },
        ],
      },
      {
        key: 'spectral',
        name: 'Spectral',
        children: [
          { key: 'fourier', name: 'Fourier sparsity' },
          { key: 'eigen', name: 'Eigenfunction decay' },
        ],
      },
      {
        key: 'dimensional',
        name: 'Dimensional',
        children: [
          { key: 'sparse', name: 'Sparsity' },
          { key: 'lowrank', name: 'Low rank' },
          { key: 'subspace', name: 'Latent subspace' },
          { key: 'vc', name: 'Finite VC dimension', summary: 'Realizable by a class of VC dimension $d<\\infty$.' },
        ],
      },
      {
        key: 'compositional',
        name: 'Compositional',
        children: [
          { key: 'factorized', name: 'Factorization' },
          { key: 'hierarchical', name: 'Hierarchy' },
        ],
      },
      {
        key: 'computational',
        name: 'Computational',
        children: [
          { key: 'parity', name: 'Sparse parities', summary: '$x\\mapsto\\prod_{i\\in S}x_i$ on $\\{\\pm1\\}^n$.' },
          { key: 'circuit', name: 'Circuits' },
          { key: 'logic', name: 'Logic' },
        ],
      },
      {
        key: 'probabilistic',
        name: 'Probabilistic',
        children: [
          { key: 'kernel', name: 'Markov kernels', mathlib: ['ProbabilityTheory.Kernel'] },
          { key: 'latent', name: 'Latent variables' },
        ],
      },
      {
        key: 'dynamical',
        name: 'Dynamical',
        children: [
          { key: 'transition', name: 'Transitions' },
          { key: 'recurrence', name: 'Recurrence' },
        ],
      },
      {
        key: 'causal',
        name: 'Causal',
        children: [
          { key: 'scm', name: 'Structural equations' },
          { key: 'intervention', name: 'Interventions' },
        ],
      },
    ],
  },
  {
    key: 'population',
    name: 'Population structure',
    summary: 'Properties of the input distribution $P_X$.',
    children: [
      {
        key: 'support',
        name: 'Support',
        children: [
          { key: 'discrete', name: 'Discrete' },
          { key: 'compact', name: 'Compact', mathlib: ['IsCompact'] },
          { key: 'singular', name: 'Singular' },
        ],
      },
      {
        key: 'density',
        name: 'Density',
        children: [
          { key: 'uniform', name: 'Uniform' },
          { key: 'concentrated', name: 'Concentrated' },
        ],
      },
      {
        key: 'dependence',
        name: 'Dependence',
        children: [
          { key: 'independent', name: 'Independent coordinates', mathlib: ['ProbabilityTheory.iIndepFun'] },
          { key: 'correlated', name: 'Correlated' },
        ],
      },
      { key: 'symmetry', name: 'Invariant measures' },
      { key: 'geometry', name: 'Manifold support' },
      { key: 'regularity', name: 'Moments & tails' },
      { key: 'mixture', name: 'Mixtures' },
      {
        key: 'temporal',
        name: 'Temporal',
        children: [
          { key: 'stationary', name: 'Stationary' },
          { key: 'drift', name: 'Drift' },
        ],
      },
    ],
  },
  {
    key: 'sampling',
    name: 'Sampling structure',
    summary: 'Properties of the observation mechanism and the realized dataset $S$.',
    children: [
      {
        key: 'dependence',
        name: 'Dependence',
        children: [
          { key: 'iid', name: 'IID', mathlib: ['ProbabilityTheory.iIndepFun'] },
          { key: 'exchangeable', name: 'Exchangeable' },
          { key: 'sequential', name: 'Sequential' },
        ],
      },
      {
        key: 'randomization',
        name: 'Randomization',
        children: [
          { key: 'random', name: 'Random' },
          { key: 'deterministic', name: 'Deterministic' },
          { key: 'adversarial', name: 'Adversarial' },
        ],
      },
      {
        key: 'coverage',
        name: 'Coverage',
        children: [
          { key: 'complete', name: 'Complete' },
          { key: 'partial', name: 'Partial' },
          { key: 'sparse', name: 'Sparse' },
        ],
      },
      {
        key: 'balance',
        name: 'Balance',
        children: [
          { key: 'balanced', name: 'Balanced' },
          { key: 'stratified', name: 'Stratified' },
        ],
      },
      {
        key: 'arrangement',
        name: 'Arrangement',
        children: [
          { key: 'grid', name: 'Grid' },
          { key: 'orbit', name: 'Orbit' },
          { key: 'subgroup', name: 'Subgroup' },
        ],
      },
      { key: 'selection', name: 'Selection & missingness' },
      {
        key: 'adaptivity',
        name: 'Adaptivity',
        children: [
          { key: 'passive', name: 'Passive' },
          { key: 'active', name: 'Active' },
        ],
      },
      {
        key: 'observation',
        name: 'Observation',
        children: [
          { key: 'noiseless', name: 'Noiseless labels' },
          { key: 'noisy', name: 'Label noise' },
          { key: 'sq', name: 'Statistical queries', summary: 'Access only to expectations up to a tolerance $\\tau$.' },
        ],
      },
    ],
  },
  {
    key: 'architecture',
    name: 'Architecture',
    summary: 'The model class $\\mathcal F$.',
    children: [
      {
        key: 'family',
        name: 'Family',
        children: [
          { key: 'linear', name: 'Linear' },
          {
            key: 'mlp',
            name: 'MLP',
            children: [
              { key: 'shallow', name: 'Two-layer MLP' },
              { key: 'deep', name: 'Deep MLP' },
            ],
          },
          { key: 'homogeneous', name: 'Homogeneous networks', summary: '$f(c\\theta;x)=c^L f(\\theta;x)$ for $c>0$.' },
          { key: 'cnn', name: 'CNN' },
          { key: 'transformer', name: 'Transformer' },
          { key: 'residual', name: 'Residual' },
        ],
      },
      {
        key: 'activation',
        name: 'Activation',
        children: [
          { key: 'sigmoidal', name: 'Sigmoidal' },
          { key: 'relu', name: 'ReLU' },
          { key: 'quadratic', name: 'Quadratic' },
        ],
      },
      {
        key: 'param',
        name: 'Parameterization',
        children: [
          { key: 'standard', name: 'Standard' },
          { key: 'ntk', name: 'NTK' },
          { key: 'mup', name: 'µP' },
        ],
      },
      {
        key: 'scale',
        name: 'Scale',
        children: [
          { key: 'finite', name: 'Finite width' },
          { key: 'infinite', name: 'Infinite-width limit' },
        ],
      },
    ],
  },
  {
    key: 'algorithm',
    name: 'Algorithm',
    summary: 'The learning procedure $\\mathcal A_t$.',
    children: [
      {
        key: 'init',
        name: 'Initialization',
        children: [
          { key: 'gaussian', name: 'Gaussian' },
          { key: 'small', name: 'Small scale' },
        ],
      },
      {
        key: 'optimizer',
        name: 'Optimizer',
        children: [
          { key: 'flow', name: 'Gradient flow' },
          { key: 'gd', name: 'Gradient descent' },
          { key: 'sgd', name: 'SGD' },
          { key: 'adam', name: 'Adam / AdamW' },
        ],
      },
      {
        key: 'regularization',
        name: 'Regularization',
        children: [
          { key: 'weightdecay', name: 'Weight decay' },
          { key: 'earlystop', name: 'Early stopping' },
        ],
      },
      { key: 'compute', name: 'Compute budget' },
    ],
  },
  {
    key: 'objective',
    name: 'Objective',
    summary: 'The loss $\\ell$ and the evaluation criterion.',
    children: [
      {
        key: 'prediction',
        name: 'Prediction',
        children: [
          { key: 'crossentropy', name: 'Cross-entropy' },
          { key: 'logistic', name: 'Logistic / exponential' },
          { key: 'squared', name: 'Squared loss' },
          { key: 'bounded', name: 'Bounded loss in [0, 1]' },
          { key: 'zeroone', name: '0–1 error' },
        ],
      },
      { key: 'likelihood', name: 'Likelihood' },
      { key: 'reconstruction', name: 'Reconstruction' },
      { key: 'reward', name: 'Reward' },
    ],
  },
];

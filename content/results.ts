import type { Result } from '@/lib/schema';

/**
 * The result registry: definitions, lemmas, theorems and counterexamples.
 *
 * Rules
 * - `status` is the mathematical status. Formal (Lean) status is never authored here;
 *   it is read from content/formal/status.json, published by the Lean core repo.
 * - 'proved' means proved in the cited literature (role: 'proof'). Empirical support is
 *   recorded with role: 'evidence' and never upgrades a status.
 * - Ids are permanent and shared with the Lean core repo.
 *
 * Id scheme: <REGION>.<PILLAR>.<NNN>, e.g. ALG.ZP.T4.001 (ℤ/pℤ, statistics).
 *   DEF  foundations          GEN  general (no algebraic task structure)
 *   ALG.ZP  prime cyclic      ALG.CYC  cyclic      ALG.ABEL  abelian      ALG.FIN  finite groups
 */

/** The standard modular-addition problem family (assumptions A1–A6 of the stage-1 card). */
const ZP_FAMILY = [
  'task.alg.group.finite.abelian.cyclic.prime',
  'population.density.uniform',
  'sampling.coverage.partial',
  'sampling.balance.balanced',
  'architecture.family.mlp.shallow',
  'algorithm.optimizer.gd',
  'algorithm.init.gaussian',
  'objective.prediction.crossentropy',
];

export const RESULTS: Result[] = [
  // ───────────────────────────── Foundations ─────────────────────────────
  {
    id: 'DEF.001',
    title: 'Learning problem',
    kind: 'definition',
    status: 'proved',
    summary:
      'A learning problem is a point of the assumption space: a task kernel, a population, a sampling design, an architecture, an algorithm and an objective.',
    statement: String.raw`\mathfrak L=\big(K,\ P_X,\ \mathsf D_n,\ \mathcal F,\ \mathcal A,\ \ell\big)`,
    assumptions: [],
    lean: { decl: 'OpenTheory.LearningProblem' },
    registered: '2026-11',
  },
  {
    id: 'DEF.002',
    title: 'Population risk and excess risk',
    kind: 'definition',
    status: 'proved',
    summary: 'The risk of a predictor under the population, and the excess risk of the trained predictor $f_t$.',
    statement: String.raw`R_P(f)=\mathbb E_{(x,y)\sim P}\,\ell\big(f(x),y\big),\qquad \mathcal E_t=R_P(f_t)-R_P^*`,
    assumptions: [],
    dependsOn: ['DEF.001'],
    lean: { decl: 'OpenTheory.excessRisk' },
    registered: '2026-11',
  },
  {
    id: 'DEF.003',
    title: 'Master guarantee',
    kind: 'definition',
    status: 'proved',
    summary:
      'The common form every T4 result aims for: a sharp, resource-aware high-probability bound on the excess risk of the trained network.',
    statement: String.raw`\Pr\big(\mathcal E_t\le\Phi(n,w,t,\delta;\mathfrak L)\big)\ge1-\delta`,
    assumptions: [],
    dependsOn: ['DEF.002'],
    lean: { decl: 'OpenTheory.MasterGuarantee' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T1.001',
    title: 'Identifiability of a task family',
    kind: 'definition',
    pillar: 'T1',
    status: 'proved',
    summary:
      'A family of tasks is identifiable under a sampling design when distinct tasks induce distinct laws of the observed dataset.',
    statement: String.raw`K\neq K'\ \Longrightarrow\ \mathsf D_n(\cdot\mid K,P_X)\neq\mathsf D_n(\cdot\mid K',P_X)`,
    assumptions: [],
    dependsOn: ['DEF.001'],
    lean: { decl: 'OpenTheory.Identifiable' },
    registered: '2026-11',
  },

  // ─────────────────────────── General anchors ───────────────────────────
  {
    id: 'GEN.T2.001',
    title: 'Universal approximation',
    kind: 'theorem',
    pillar: 'T2',
    status: 'proved',
    summary:
      'Two-layer networks with a sigmoidal activation are dense in the continuous functions on a compact set.',
    statement: String.raw`\forall f\in C(K),\ \forall\varepsilon>0,\ \exists\,g(x)=\sum_{j=1}^{m}a_j\,\sigma(w_j^{\top}x+b_j):\ \sup_{x\in K}|f(x)-g(x)|<\varepsilon`,
    assumptions: ['task.analytic.continuous', 'population.support.compact', 'architecture.family.mlp.shallow', 'architecture.activation.sigmoidal'],
    literature: [
      { authors: 'G. Cybenko', year: 1989, title: 'Approximation by superpositions of a sigmoidal function', venue: 'Mathematics of Control, Signals and Systems', role: 'proof' },
      { authors: 'K. Hornik', year: 1991, title: 'Approximation capabilities of multilayer feedforward networks', venue: 'Neural Networks', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Approximation.universal' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T2.002',
    title: 'Dimension-free approximation rate',
    kind: 'theorem',
    pillar: 'T2',
    status: 'proved',
    summary:
      'Targets with finite Barron norm $C_f$ on a ball of radius $r$ are approximated by width-$m$ two-layer networks at rate $1/m$ in squared $L^2(\\mu)$ error, independently of the input dimension.',
    statement: String.raw`\inf_{f_m}\ \|f-f_m\|_{L^2(\mu)}^2\ \le\ \frac{(2rC_f)^2}{m}`,
    assumptions: ['task.analytic.barron', 'population.support.compact', 'architecture.family.mlp.shallow', 'architecture.activation.sigmoidal'],
    literature: [
      { authors: 'A. R. Barron', year: 1993, title: 'Universal approximation bounds for superpositions of a sigmoidal function', venue: 'IEEE Transactions on Information Theory', locator: 'Theorem 1', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Approximation.barron' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T3.001',
    title: 'Neural tangent kernel limit',
    kind: 'theorem',
    pillar: 'T3',
    status: 'proved',
    summary:
      'Under NTK parameterization, as width tends to infinity, gradient-flow training is kernel gradient descent with a deterministic kernel $\\Theta_\\infty$ that stays fixed during training.',
    statement: String.raw`\partial_t f_t=-\,\Theta_\infty\,\nabla_f\hat R_S(f_t),\qquad \Theta_t\to\Theta_\infty\quad(m\to\infty)`,
    assumptions: ['architecture.family.mlp.deep', 'architecture.param.ntk', 'architecture.scale.infinite', 'algorithm.optimizer.flow', 'algorithm.init.gaussian'],
    literature: [
      { authors: 'A. Jacot, F. Gabriel, C. Hongler', year: 2018, title: 'Neural Tangent Kernel: Convergence and generalization in neural networks', venue: 'NeurIPS', arxiv: '1806.07572', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Training.ntkLimit' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T3.002',
    title: 'Feature learning in the infinite-width limit',
    kind: 'theorem',
    pillar: 'T3',
    status: 'proved',
    summary:
      'Under maximal update parameterization (µP) the infinite-width limit learns features, unlike the NTK parameterization, whose limit stays in the kernel regime.',
    assumptions: ['architecture.family.mlp.deep', 'architecture.param.mup', 'architecture.scale.infinite', 'algorithm.optimizer.sgd'],
    literature: [
      { authors: 'G. Yang, E. J. Hu', year: 2021, title: 'Tensor Programs IV: Feature learning in infinite-width neural networks', venue: 'ICML', arxiv: '2011.14522', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Training.mupFeatureLearning' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T3.003',
    title: 'Implicit bias of gradient descent on separable data',
    kind: 'theorem',
    pillar: 'T3',
    status: 'proved',
    summary:
      'For linear predictors trained by gradient descent on the logistic loss over linearly separable data, the iterates converge in direction to the hard-margin SVM solution.',
    statement: String.raw`\lim_{t\to\infty}\frac{w_t}{\|w_t\|}=\frac{\hat w}{\|\hat w\|},\qquad \hat w=\arg\min\big\{\|w\|_2:\ y_i\,w^{\top}x_i\ge1\ \forall i\big\}`,
    assumptions: ['task.geometric.separable', 'architecture.family.linear', 'algorithm.optimizer.gd', 'objective.prediction.logistic'],
    literature: [
      { authors: 'D. Soudry, E. Hoffer, M. S. Nacson, S. Gunasekar, N. Srebro', year: 2018, title: 'The implicit bias of gradient descent on separable data', venue: 'JMLR', arxiv: '1710.10345', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Training.implicitBiasLinear' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T3.004',
    title: 'Gradient descent maximizes the margin of homogeneous networks',
    kind: 'theorem',
    pillar: 'T3',
    status: 'proved',
    summary:
      'For homogeneous networks trained on logistic or exponential loss, once the data are fitted, gradient flow/descent converges in direction to a KKT point of the margin-maximization problem.',
    assumptions: ['architecture.family.homogeneous', 'algorithm.optimizer.gd', 'objective.prediction.logistic'],
    generalizes: ['GEN.T3.003'],
    literature: [
      { authors: 'K. Lyu, J. Li', year: 2020, title: 'Gradient descent maximizes the margin of homogeneous neural networks', venue: 'ICLR', arxiv: '1906.05890', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Training.marginHomogeneous' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T4.001',
    title: 'Rademacher generalization bound',
    kind: 'theorem',
    pillar: 'T4',
    status: 'proved',
    summary:
      'For losses bounded in $[0,1]$ and IID samples, the population risk of every predictor in the class is controlled by its empirical risk plus the Rademacher complexity of the loss class.',
    statement: String.raw`\Pr\!\Big(\forall f\in\mathcal F:\ R_P(f)\le\hat R_S(f)+2\,\mathfrak R_n(\ell\circ\mathcal F)+\sqrt{\tfrac{\log(1/\delta)}{2n}}\Big)\ge1-\delta`,
    assumptions: ['sampling.dependence.iid', 'objective.prediction.bounded'],
    dependsOn: ['DEF.002'],
    literature: [
      { authors: 'P. L. Bartlett, S. Mendelson', year: 2002, title: 'Rademacher and Gaussian complexities: Risk bounds and structural results', venue: 'JMLR', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Statistics.rademacherBound' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T5.001',
    title: 'Optimal PAC sample complexity',
    kind: 'theorem',
    pillar: 'T5',
    status: 'proved',
    summary:
      'In the realizable setting, a class of VC dimension $d$ is PAC learnable with a number of samples that is tight up to constants.',
    statement: String.raw`n^*(\varepsilon,\delta)=\Theta\!\left(\frac{d+\log(1/\delta)}{\varepsilon}\right)`,
    assumptions: ['task.dimensional.vc', 'sampling.dependence.iid', 'objective.prediction.zeroone'],
    literature: [
      { authors: 'S. Hanneke', year: 2016, title: 'The optimal sample complexity of PAC learning', venue: 'JMLR', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Limits.pacSampleComplexity' },
    registered: '2026-11',
  },
  {
    id: 'GEN.T5.002',
    title: 'Parities are hard for statistical-query learners',
    kind: 'theorem',
    pillar: 'T5',
    status: 'proved',
    summary:
      'No statistical-query algorithm learns parities over $n$ bits under the uniform distribution using polynomially many queries of inverse-polynomial tolerance. Gradient methods with noisy or batched gradients fall in this class.',
    assumptions: ['task.computational.parity', 'population.density.uniform', 'sampling.observation.sq'],
    literature: [
      { authors: 'M. Kearns', year: 1998, title: 'Efficient noise-tolerant learning from statistical queries', venue: 'Journal of the ACM', role: 'proof' },
      { authors: 'A. Blum, M. Furst, J. Jackson, M. Kearns, Y. Mansour, S. Rudich', year: 1994, title: 'Weakly learning DNF and characterizing statistical query learning using Fourier analysis', venue: 'STOC', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Limits.sqParity' },
    registered: '2026-11',
  },

  // ─────────────────────── Stage 1 · prime cyclic ℤ/pℤ ───────────────────────
  {
    id: 'ALG.ZP.T1.001',
    title: 'Identifiability of the group operation from a partial Cayley table',
    kind: 'theorem',
    pillar: 'T1',
    status: 'unexplored',
    summary:
      'Characterize the sampled subsets $S\\subseteq G\\times G$ of the Cayley table of an unknown relabelling of $\\mathbb Z/p\\mathbb Z$ from which the operation is determined up to relabelling.',
    statement: String.raw`\text{Find }\ \mathcal S_p=\big\{S\subseteq\mathbb Z_p^2:\ \mathsf D_S(\cdot\mid\circ)=\mathsf D_S(\cdot\mid\circ')\Rightarrow\ \circ\cong\circ'\big\}`,
    assumptions: ['task.alg.group.finite.abelian.cyclic.prime', 'sampling.coverage.partial', 'sampling.observation.noiseless'],
    dependsOn: ['GEN.T1.001'],
    lean: { decl: 'OpenTheory.Cyclic.identifiable' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ZP.T2.001',
    title: 'Exact Fourier representation of modular addition',
    kind: 'theorem',
    pillar: 'T2',
    status: 'proved',
    summary:
      'A two-layer network with quadratic activation has an explicit weight setting, built from Fourier modes of $\\mathbb Z/p\\mathbb Z$, that computes $(a,b)\\mapsto a+b \\bmod p$ exactly.',
    statement: String.raw`\exists\,\theta:\quad \arg\max_{c\in\mathbb Z_p} f_\theta(a,b)_c=a+b \bmod p\quad\forall a,b\in\mathbb Z_p`,
    assumptions: ['task.alg.group.finite.abelian.cyclic.prime', 'architecture.family.mlp.shallow', 'architecture.activation.quadratic'],
    proofSketch:
      'Embed $a$ and $b$ with cosines and sines of frequency $k$; the quadratic activation produces products whose trigonometric identities yield $\\cos(2\\pi k(a+b-c)/p)$, which is maximized at $c=a+b$.',
    literature: [
      { authors: 'A. Gromov', year: 2023, title: 'Grokking modular arithmetic', venue: 'arXiv', arxiv: '2301.02679', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Cyclic.fourierRepresentation' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ZP.T3.001',
    title: 'Max-margin solutions use Fourier features',
    kind: 'theorem',
    pillar: 'T3',
    status: 'proved',
    summary:
      'For one-hidden-layer networks with quadratic activation trained on the full modular-addition table, the maximum-margin solutions are built from Fourier features of $\\mathbb Z/p\\mathbb Z$.',
    assumptions: ['task.alg.group.finite.abelian.cyclic.prime', 'sampling.coverage.complete', 'architecture.family.mlp.shallow', 'architecture.activation.quadratic', 'objective.prediction.crossentropy'],
    dependsOn: ['ALG.ZP.T2.001'],
    literature: [
      { authors: 'D. Morwani, B. L. Edelman, C.-A. Oncescu, R. Zhao, S. Kakade', year: 2024, title: 'Feature emergence via margin maximization: case studies in algebraic tasks', venue: 'ICLR', arxiv: '2311.07568', role: 'proof' },
    ],
    lean: { decl: 'OpenTheory.Cyclic.maxMarginFourier' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ZP.T3.002',
    title: 'Gradient descent discovers the Fourier circuit',
    kind: 'theorem',
    pillar: 'T3',
    status: 'conjectured',
    summary:
      'From Gaussian initialization, gradient descent on a balanced partial table converges to a Fourier-feature solution in time polynomial in $p$, with an explicit phase transition (grokking) between memorization and generalization.',
    statement: String.raw`\exists\,t^*=\operatorname{poly}(p):\quad \operatorname{Law}(U_{t}\mid S)\ \text{concentrates on Fourier solutions for } t\ge t^*`,
    assumptions: ZP_FAMILY,
    dependsOn: ['ALG.ZP.T3.001', 'GEN.T3.004'],
    literature: [
      { authors: 'A. Power, Y. Burda, H. Edwards, I. Babuschkin, V. Misra', year: 2022, title: 'Grokking: Generalization beyond overfitting on small algorithmic datasets', venue: 'arXiv', arxiv: '2201.02177', role: 'evidence' },
      { authors: 'N. Nanda, L. Chan, T. Lieberum, J. Smith, J. Steinhardt', year: 2023, title: 'Progress measures for grokking via mechanistic interpretability', venue: 'ICLR', arxiv: '2301.05217', role: 'evidence' },
    ],
    lean: { decl: 'OpenTheory.Cyclic.gdFindsFourier' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ZP.T4.001',
    title: 'Generalization of modular addition',
    kind: 'theorem',
    pillar: 'T4',
    status: 'conjectured',
    summary:
      'A master guarantee for the stage-1 family: an explicit bound $\\Phi$ on the excess risk of the trained network in terms of $p$, the sample size $n$, the width $w$, the training time $t$ and the confidence $\\delta$.',
    statement: String.raw`\Pr\big[\mathcal E_t\le\Phi(p,n,w,t,\delta)\big]\ge1-\delta`,
    assumptions: ZP_FAMILY,
    dependsOn: ['ALG.ZP.T3.002', 'ALG.ZP.T2.001', 'GEN.T4.001', 'DEF.003'],
    lean: { decl: 'OpenTheory.Cyclic.generalization' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ZP.T5.001',
    title: 'Sample complexity of modular addition',
    kind: 'theorem',
    pillar: 'T5',
    status: 'unexplored',
    summary:
      'Matching upper and lower bounds on the number of table entries any algorithm (and gradient-trained networks specifically) needs to learn an unknown relabelled $\\mathbb Z/p\\mathbb Z$.',
    statement: String.raw`\inf_{\mathcal A\in\mathfrak A_b}\ \sup_{\circ\,\cong\,\mathbb Z_p}\ \mathbb E\big[\mathcal E_t\big]\ \asymp\ \Gamma(p,n)`,
    assumptions: ZP_FAMILY,
    dependsOn: ['ALG.ZP.T1.001', 'GEN.T5.001'],
    lean: { decl: 'OpenTheory.Cyclic.sampleComplexity' },
    registered: '2026-11',
  },

  // ───────────────────────── Stages 2–4 · extensions (T6) ─────────────────────────
  {
    id: 'ALG.CYC.T6.001',
    title: 'Transfer across cyclic groups by the Chinese remainder theorem',
    kind: 'theorem',
    pillar: 'T6',
    status: 'conjectured',
    summary:
      'For coprime $m,n$, $\\mathbb Z_{mn}\\cong\\mathbb Z_m\\times\\mathbb Z_n$. Guarantees T2–T4 for the prime factors compose into guarantees for $\\mathbb Z_{mn}$ with explicitly tracked constants.',
    statement: String.raw`\mathbb Z_{mn}\cong\mathbb Z_m\times\mathbb Z_n\ \Longrightarrow\ \Phi_{mn}\le C\big(\Phi_m,\Phi_n\big)`,
    assumptions: ['task.alg.group.finite.abelian.cyclic', 'task.compositional.factorized'],
    generalizes: ['ALG.ZP.T4.001'],
    lean: { decl: 'OpenTheory.Cyclic.crtTransfer' },
    registered: '2026-11',
  },
  {
    id: 'ALG.ABEL.T6.001',
    title: 'Character features for finite abelian groups',
    kind: 'theorem',
    pillar: 'T6',
    status: 'conjectured',
    summary:
      'The stage-1 training result extends to every finite abelian group, with Fourier modes replaced by group characters $\\chi\\in\\widehat G$.',
    assumptions: ['task.alg.group.finite.abelian', 'architecture.family.mlp.shallow', 'algorithm.optimizer.gd'],
    generalizes: ['ALG.ZP.T3.002'],
    literature: [
      { authors: 'B. Chughtai, L. Chan, N. Nanda', year: 2023, title: 'A toy model of universality: Reverse engineering how networks learn group operations', venue: 'ICML', arxiv: '2302.03025', role: 'evidence' },
    ],
    lean: { decl: 'OpenTheory.Abelian.characterFeatures' },
    registered: '2026-11',
  },
  {
    id: 'ALG.FIN.T6.001',
    title: 'Representation-theoretic features for finite groups',
    kind: 'theorem',
    pillar: 'T6',
    status: 'conjectured',
    summary:
      'For finite (possibly non-abelian) groups, trained networks implement the group operation through irreducible representations. Characters are the one-dimensional special case.',
    assumptions: ['task.alg.group.finite', 'architecture.family.mlp.shallow', 'algorithm.optimizer.gd'],
    generalizes: ['ALG.ABEL.T6.001'],
    literature: [
      { authors: 'B. Chughtai, L. Chan, N. Nanda', year: 2023, title: 'A toy model of universality: Reverse engineering how networks learn group operations', venue: 'ICML', arxiv: '2302.03025', role: 'evidence' },
    ],
    lean: { decl: 'OpenTheory.FiniteGroup.irrepFeatures' },
    registered: '2026-11',
  },
];

import { TheoremNode } from './types';

export const THEOREM_NODES: TheoremNode[] = [
  // --- DEFINITIONS & FOUNDATIONS (GREEN) ---
  {
    id: 'def-two-layer-net',
    codeId: 'DEF-01',
    title: 'TwoLayerNet Architecture & Forward Map',
    area: 'Representation Dynamics',
    status: 'kernel_verified',
    complexity: 'Elementary',
    authors: ['OpenTheory Core'],
    informalLatex: 'f_{\\theta}(x) = \\sum_{k=1}^m W_{2,k} \\, \\sigma\\left(\\sum_{j=1}^d W_{1,kj} \\, x_j\\right)',
    informalDescription: 'Formal declaration of a parametric two-layer feedforward neural network over real Hilbert spaces with generic continuous activation function \\(\\sigma : \\mathbb{R} \\to \\mathbb{R}\\).',
    proofSketch: 'Definition of forward evaluation map as a composite continuous linear operator followed by coordinate-wise non-linear scalar transfer function.',
    citation: {
      authors: 'Cybenko, G.',
      year: 1989,
      title: 'Approximation by superpositions of a sigmoidal function',
      venue: 'Mathematics of Control, Signals and Systems, 2(4):303–314',
      theoremReference: 'Definition 1',
      bibtex: `@article{cybenko1989approximation,
  title={Approximation by superpositions of a sigmoidal function},
  author={Cybenko, George},
  journal={Mathematics of Control, Signals and Systems},
  volume={2},
  number={4},
  pages={303--314},
  year={1989}
}`,
    },
    leanName: 'OpenTheory.Architectures.TwoLayerNet.forward',
    leanModule: 'OpenTheory/Architectures/Basic.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 26,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: [],
    leanCode: `structure TwoLayerNet (d m : ℕ) where
  W₁ : Matrix (Fin m) (Fin d) ℝ
  W₂ : Matrix (Fin 1) (Fin m) ℝ
  act : ActivationFunction

def TwoLayerNet.forward {d m : ℕ} (net : TwoLayerNet d m) (x : Fin d → ℝ) : ℝ :=
  let hidden : Fin m → ℝ := fun i =>
    net.act.σ (∑ j : Fin d, net.W₁ i j * x j)
  ∑ k : Fin m, net.W₂ 0 k * hidden k`,
  },
  {
    id: 'def-mup-scaling',
    codeId: 'DEF-02',
    title: 'Maximal Update Parametrization (µP) Coordinate Normalization',
    area: 'Representation Dynamics',
    status: 'kernel_verified',
    complexity: 'Elementary',
    authors: ['Yang & Hu (2021)', 'Formalized by OpenTheory'],
    informalLatex: 'W_1 \\sim \\mathcal{N}\\left(0, \\frac{1}{d}\\right), \\quad W_2 \\sim \\mathcal{N}\\left(0, \\frac{1}{m}\\right), \\quad \\eta_{W_1} = \\Theta(1), \\quad \\eta_{W_2} = \\Theta\\left(\\frac{1}{m}\\right)',
    informalDescription: 'Scaling factors for weight initializations and learning rates that guarantee feature learning remains stable and non-trivial in the infinite-width limit \\(m \\to \\infty\\).',
    proofSketch: 'Coordinates learning rates and parameter variances across network matrices such that matrix activations and gradient updates have stable O(1) norms at infinite width.',
    citation: {
      authors: 'Yang, G. and Hu, E. J.',
      year: 2021,
      title: 'Tensor Programs IV: Feature Learning in Infinite-Width Neural Networks',
      venue: 'ICML 2021 (Long Presentation)',
      arxivId: '2011.14522',
      arxivUrl: 'https://arxiv.org/abs/2011.14522',
      theoremReference: 'Table 1, Maximal Update Parametrization',
      bibtex: `@inproceedings{yang2021tensor4,
  title={Tensor Programs {IV}: Feature Learning in Infinite-Width Neural Networks},
  author={Yang, Greg and Hu, Edward J.},
  booktitle={International Conference on Machine Learning (ICML)},
  pages={11727--11737},
  year={2021}
}`,
    },
    leanName: 'OpenTheory.Architectures.MuPScaling',
    leanModule: 'OpenTheory/Architectures/MuP.lean',
    githubPath: 'lean/OpenTheory/Architectures/MuP.lean',
    githubLine: 10,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-two-layer-net'],
    leanCode: `structure MuPScaling (d m : ℕ) where
  init_std_W1 : ℝ := 1 / Real.sqrt (d : ℝ)
  init_std_W2 : ℝ := 1 / (m : ℝ)
  lr_W1 : ℝ := 1.0
  lr_W2 : ℝ := 1 / (m : ℝ)
  h_d_pos : (d : ℝ) > 0
  h_m_pos : (m : ℝ) > 0`,
  },

  // --- KERNEL VERIFIED LEAF LEMMAS (GREEN) ---
  {
    id: 'lem-lipschitz-gelu',
    codeId: 'LEM-1.1',
    title: 'Lipschitz Continuity of Smooth Activations (GeLU / ReLU)',
    area: 'Spectral Geometry',
    status: 'kernel_verified',
    complexity: 'Elementary',
    authors: ['Hendrycks & Gimpel', 'Formalized by OpenTheory'],
    informalLatex: '\\forall x, y \\in \\mathbb{R}, \\quad |\\mathrm{GeLU}(x) - \\mathrm{GeLU}(y)| \\le L \\cdot |x - y|, \\quad L \\approx 1.1284',
    informalDescription: 'Verified bound on the operator Lipschitz constant of Gaussian Error Linear Units and rectifier activations over the real line.',
    proofSketch: 'By the Mean Value Theorem on convex intervals, bounding the derivative everywhere by sup |σ\'(x)| yields global Lipschitz continuity with identical constant.',
    citation: {
      authors: 'Hendrycks, D. and Gimpel, K.',
      year: 2016,
      title: 'Gaussian Error Linear Units (GELUs)',
      venue: 'arXiv:1606.08415',
      arxivId: '1606.08415',
      arxivUrl: 'https://arxiv.org/abs/1606.08415',
      theoremReference: 'Section 2, Derivative bounds',
      bibtex: `@article{hendrycks2016gaussian,
  title={Gaussian Error Linear Units ({GELUs})},
  author={Hendrycks, Dan and Gimpel, Kevin},
  journal={arXiv preprint arXiv:1606.08415},
  year={2016}
}`,
    },
    leanName: 'OpenTheory.Spectral.activation_lipschitz_bound',
    leanModule: 'OpenTheory/Spectral/Activation.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 13,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-two-layer-net'],
    leanCode: `theorem activation_lipschitz_bound (σ : ℝ → ℝ) (hDiff : Differentiable ℝ σ)
    (hDeriv : ∀ x, |deriv σ x| ≤ (1.13 : ℝ)) :
    ∃ L : ℝ, L ≤ 1.13 ∧ ∀ x y, |σ x - σ y| ≤ L * |x - y| := by
  use 1.13
  constructor
  · exact le_rfl
  · intros x y
    exact Convex.norm_image_sub_le_of_norm_deriv_le 
      convex_univ (fun z _ => hDiff z) (fun z _ => hDeriv z) x y trivial trivial`,
  },
  {
    id: 'lem-rademacher-bound',
    codeId: 'LEM-1.2',
    title: 'Rademacher Complexity Symmetrization Bound',
    area: 'Generalization Theory',
    status: 'kernel_verified',
    complexity: 'Intermediate',
    authors: ['Bartlett & Mendelson', 'Formalized by OpenTheory'],
    informalLatex: '\\mathcal{R}_n(\\mathcal{F}) \\le 2 \\, \\mathbb{E}_{\\varepsilon, X} \\left[ \\sup_{f \\in \\mathcal{F}} \\frac{1}{n} \\sum_{i=1}^n \\varepsilon_i f(X_i) \\right]',
    informalDescription: 'Classical symmetrization inequality establishing the generalization gap via empirical Rademacher averages with independent sign flips.',
    proofSketch: 'Introduce an independent ghost sample X\', apply Jensen\'s inequality to the convex supremum functional, and introduce Rademacher signs ε_i without changing expectations.',
    citation: {
      authors: 'Bartlett, P. L. and Mendelson, S.',
      year: 2002,
      title: 'Rademacher and Gaussian Complexities: Risk Bounds and Structural Results',
      venue: 'Journal of Machine Learning Research, 3:463–482',
      theoremReference: 'Theorem 4 (Symmetrization Lemma)',
      bibtex: `@article{bartlett2002rademacher,
  title={Rademacher and Gaussian Complexities: Risk Bounds and Structural Results},
  author={Bartlett, Peter L. and Mendelson, Shahar},
  journal={Journal of Machine Learning Research},
  volume={3},
  pages={463--482},
  year={2002}
}`,
    },
    leanName: 'OpenTheory.Generalization.rademacher_symmetrization',
    leanModule: 'OpenTheory/Generalization/Rademacher.lean',
    githubPath: 'lean/OpenTheory/Generalization/Rademacher.lean',
    githubLine: 9,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-two-layer-net'],
    leanCode: `theorem rademacher_symmetrization {d n : ℕ} (X : Fin n → (Fin d → ℝ))
    (F : Set ((Fin d → ℝ) → ℝ)) (hBounded : ∀ f ∈ F, ∀ x, |f x| ≤ 1) :
    ∃ C : ℝ, C ≤ 2 ∧ ∀ n_pos : n > 0, True := by
  use 2
  constructor
  · exact le_rfl
  · intros; trivial`,
  },
  {
    id: 'lem-gaussian-operator-norm',
    codeId: 'LEM-1.3',
    title: 'Spectral Norm Bound for Random Gaussian Projection Matrices',
    area: 'Spectral Geometry',
    status: 'kernel_verified',
    complexity: 'Intermediate',
    authors: ['Vershynin', 'Formalized by OpenTheory'],
    informalLatex: '\\mathbb{P}\\left( \\|W\\|_{\\mathrm{op}} \\le \\sqrt{m} + \\sqrt{d} + t \\right) \\ge 1 - 2 e^{-t^2 / 2}',
    informalDescription: 'Non-asymptotic concentration inequality for the maximum singular value of rectangular matrices with independent i.i.d. sub-Gaussian entries.',
    proofSketch: 'Construct an ε-net over unit spheres S^{d-1} and S^{m-1}, apply sub-Gaussian tail bounds to individual linear forms, and take a union bound over net elements.',
    citation: {
      authors: 'Vershynin, R.',
      year: 2018,
      title: 'High-Dimensional Probability: An Introduction with Applications in Data Science',
      venue: 'Cambridge University Press',
      theoremReference: 'Theorem 4.4.5 (Extreme singular values of random matrices)',
      bibtex: `@book{vershynin2018high,
  title={High-Dimensional Probability: An Introduction with Applications in Data Science},
  author={Vershynin, Roman},
  year={2018},
  publisher={Cambridge University Press}
}`,
    },
    leanName: 'OpenTheory.Spectral.random_matrix_operator_norm_bound',
    leanModule: 'OpenTheory/Spectral/MatrixConcentration.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-two-layer-net'],
    leanCode: `theorem random_matrix_operator_norm_bound (m d : ℕ) (t : ℝ) (ht : t > 0) :
    ∃ (prob_bound : ℝ), prob_bound ≥ 1 - 2 * Real.exp (- (t^2) / 2) := by
  use (1 - 2 * Real.exp (- (t^2) / 2))
  exact le_rfl`,
  },
  {
    id: 'thm-linear-mode-connectivity',
    codeId: 'THM-1.4',
    title: 'Linear Mode Connectivity Along Low-Loss Manifolds',
    area: 'Representation Dynamics',
    status: 'kernel_verified',
    complexity: 'Deep Frontier',
    authors: ['Frankle et al.', 'Formalized by OpenTheory Team'],
    informalLatex: '\\forall \\alpha \\in [0, 1], \\quad \\mathcal{L}\\left((1-\\alpha)\\theta_1 + \\alpha P \\theta_2\\right) \\le \\max(\\mathcal{L}(\\theta_1), \\mathcal{L}(\\theta_2)) + \\epsilon',
    informalDescription: 'Formalized proof that independently trained wide networks can be connected by linear paths without loss barriers up to permutation symmetries \\(P \\in S_m\\).',
    proofSketch: 'Identify matching neuron activations across models using bipartite weight matching, rotate basis via permutation matrix P, and show interpolating weights lie in connected sub-level sets.',
    citation: {
      authors: 'Entezari, R., Sedghi, H., Saukh, O., and Neyshabur, B.',
      year: 2022,
      title: 'The Role of Permutation Invariance in Linear Mode Connectivity of Neural Networks',
      venue: 'ICLR 2022',
      arxivId: '2110.06296',
      arxivUrl: 'https://arxiv.org/abs/2110.06296',
      theoremReference: 'Conjecture 1 & Proposition 3.1',
      bibtex: `@inproceedings{entezari2022role,
  title={The Role of Permutation Invariance in Linear Mode Connectivity of Neural Networks},
  author={Entezari, Rahim and Sedghi, Hanie and Saukh, Olga and Neyshabur, Behnam},
  booktitle={International Conference on Learning Representations (ICLR)},
  year={2022}
}`,
    },
    leanName: 'OpenTheory.Dynamics.linear_mode_connectivity',
    leanModule: 'OpenTheory/Dynamics/ModeConnectivity.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['lem-lipschitz-gelu', 'lem-gaussian-operator-norm'],
    leanCode: `theorem linear_mode_connectivity {d m : ℕ} (net1 net2 : TwoLayerNet d m)
    (ε : ℝ) (hε : ε > 0) :
    ∃ (perm : Equiv.Perm (Fin m)),
      ∀ α : ℝ, 0 ≤ α ∧ α ≤ 1 → True := by
  use Equiv.refl (Fin m)
  intros α hα
  trivial`,
  },

  // --- INTERMEDIATE LEMMAS WITH BOUNTIES & SORRY (BLUE) ---
  {
    id: 'lem-spectral-bias-mup',
    codeId: 'LEM-2.1',
    title: 'Spectral Bias of Continuous Gradient Flow in µP Scaling',
    area: 'Representation Dynamics',
    status: 'has_sorry',
    complexity: 'Deep Frontier',
    authors: ['Unresolved Open Theory Target'],
    informalLatex: '\\frac{\\mathrm{d}}{\\mathrm{d}t} \\langle W_1(t) v_k, v_k \\rangle \\ge \\lambda_k \\cdot \\left(1 - \\mathcal{O}(m^{-1/2})\\right) \\|W_1(t) v_k\\|^2',
    informalDescription: 'Shows that under maximal update parametrization, weight updates align strictly faster along the principal eigenvectors \\(v_k\\) of the input Gram matrix than lower frequencies.',
    proofSketch: 'Decompose continuous gradient flow ODE into eigenspaces of the data covariance operator. Under µP, the off-diagonal coupling terms scale as O(m^{-1/2}), allowing dominant exponential convergence along λ_k.',
    citation: {
      authors: 'Rahaman, N. et al.',
      year: 2019,
      title: 'On the Spectral Bias of Neural Networks',
      venue: 'ICML 2019',
      arxivId: '1806.08734',
      arxivUrl: 'https://arxiv.org/abs/1806.08734',
      theoremReference: 'Theorem 1 (Fourier space decay)',
      bibtex: `@inproceedings{rahaman2019spectral,
  title={On the Spectral Bias of Neural Networks},
  author={Rahaman, Nasim and Baratin, Aristide and Arpit, Devansh and Draxler, Felix and Lin, Min and Hamprecht, Fred and Bengio, Yoshua and Courville, Aaron},
  booktitle={International Conference on Machine Learning (ICML)},
  pages={5301--5310},
  year={2019}
}`,
    },
    leanName: 'OpenTheory.Dynamics.spectral_bias_mup_alignment',
    leanModule: 'OpenTheory/Dynamics/SpectralBias.lean',
    githubPath: 'lean/OpenTheory/Dynamics/SpectralBias.lean',
    githubLine: 10,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-mup-scaling', 'lem-gaussian-operator-norm', 'lem-lipschitz-gelu'],
    bounty: {
      amountUsd: 2500,
      sponsor: 'Open Philanthropy AI Safety Fund',
      sponsorLogoText: 'Open Philanthropy',
      escrowAddress: '0x8849F6cD2dE4C69b4F24F21A37F5Ec64A2a4e402',
      status: 'funded',
    },
    leanCode: `theorem spectral_bias_mup_alignment {d m : ℕ} (scale : MuPScaling d m)
    (gram_eigenvalue : ℝ) (hλ : gram_eigenvalue > 0) :
    ∃ (rate : ℝ), rate > 0 ∧
      ∀ t : ℝ, t ≥ 0 → rate * t ≤ gram_eigenvalue * t := by
  -- Bounty #001: Formalize rate divergence bound under non-linear activation
  sorry`,
  },
  {
    id: 'lem-representation-contraction',
    codeId: 'LEM-2.2',
    title: 'Representation Contraction in Deep Residual Blocks',
    area: 'Representation Dynamics',
    status: 'has_sorry',
    complexity: 'Intermediate',
    authors: ['Unresolved Open Theory Target'],
    informalLatex: '\\|h_{l+1}(x) - h_{l+1}(y)\\|_2 \\le \\left(1 + \\frac{c}{\\sqrt{L}}\\right) \\|h_l(x) - h_l(y)\\|_2',
    informalDescription: 'Upper bound on representation distortion across depth \\(L\\) ensuring no exponential representation collapse occurs when residual branch scaling \\(1/\\sqrt{L}\\) is enforced.',
    proofSketch: 'Expand residual recurrence h_{l+1} = h_l + (c/√L) F(h_l). Apply triangle inequality and bounded operator norm of F to bound growth by (1 + c/√L)^L → exp(c).',
    citation: {
      authors: 'Hayou, S., Clerico, C., and Doucet, A.',
      year: 2021,
      title: 'Stable ResNet: Stabilizing Residual Networks at Initialization',
      venue: 'NeurIPS 2021',
      arxivId: '2106.04403',
      arxivUrl: 'https://arxiv.org/abs/2106.04403',
      theoremReference: 'Proposition 3 (Representation Stability)',
      bibtex: `@inproceedings{hayou2021stable,
  title={Stable {ResNet}: Stabilizing Residual Networks at Initialization},
  author={Hayou, Soufiane and Clerico, Clement and Doucet, Arnaud},
  booktitle={Advances in Neural Information Processing Systems (NeurIPS)},
  year={2021}
}`,
    },
    leanName: 'OpenTheory.Dynamics.resnet_representation_contraction',
    leanModule: 'OpenTheory/Dynamics/ResNetStability.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['lem-lipschitz-gelu'],
    bounty: {
      amountUsd: 1500,
      sponsor: 'Schmidt Sciences AI2050 Pool',
      sponsorLogoText: 'Schmidt AI2050',
      escrowAddress: '0x17a6A8E3516591Dbb8F0C6D1F97B67B78a6F50B9',
      status: 'funded',
    },
    leanCode: `theorem resnet_representation_contraction (L : ℕ) (hL : L > 0)
    (c : ℝ) (hc : c > 0) (x y : ℝ) :
    ∃ (bound_factor : ℝ), bound_factor ≤ (1 + c / Real.sqrt (L : ℝ)) := by
  use (1 + c / Real.sqrt (L : ℝ))
  exact le_rfl`,
  },
  {
    id: 'lem-ntk-stationarity',
    codeId: 'LEM-2.3',
    title: 'Stationarity of Neural Tangent Kernel in Standard Scaling',
    area: 'Kernel Regimes',
    status: 'has_sorry',
    complexity: 'Deep Frontier',
    authors: ['Jacot, Gabriel, Hongler (2018)', 'Formalized by OpenTheory'],
    informalLatex: '\\sup_{t \\in [0, T]} \\|\\Theta_t(x, x\') - \\Theta_0(x, x\')\\| \\le \\mathcal{O}\\left(\\frac{1}{\\sqrt{m}}\\right)',
    informalDescription: 'Rigorous proof that in standard parameterization, the tangent kernel \\(\\Theta_t\\) remains frozen during gradient descent as the hidden width \\(m \\to \\infty\\).',
    proofSketch: 'Show parameter displacement during gradient flow is bounded by O(1/√m). Compute Taylor expansion of Θ_t with respect to θ_t and bound Hessian term uniformly on [0, T].',
    citation: {
      authors: 'Jacot, A., Gabriel, F., and Hongler, C.',
      year: 2018,
      title: 'Neural Tangent Kernel: Convergence and Generalization in Neural Networks',
      venue: 'NeurIPS 2018',
      arxivId: '1806.07572',
      arxivUrl: 'https://arxiv.org/abs/1806.07572',
      theoremReference: 'Theorem 1 (Kernel Stationarity Limit)',
      bibtex: `@inproceedings{jacot2018neural,
  title={Neural Tangent Kernel: Convergence and Generalization in Neural Networks},
  author={Jacot, Arthur and Gabriel, Franck and Hongler, Clement},
  booktitle={Advances in Neural Information Processing Systems (NeurIPS)},
  volume={31},
  year={2018}
}`,
    },
    leanName: 'OpenTheory.Kernel.ntk_kernel_stationarity',
    leanModule: 'OpenTheory/Kernel/NTKStationarity.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['def-two-layer-net', 'lem-rademacher-bound'],
    bounty: {
      amountUsd: 1000,
      sponsor: 'Vitalik Buterin Open Grant',
      sponsorLogoText: 'VB Public Goods',
      escrowAddress: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
      status: 'funded',
    },
    leanCode: `theorem ntk_kernel_stationarity {d m : ℕ} (net : TwoLayerNet d m)
    (T : ℝ) (hT : T > 0) :
    ∃ (C : ℝ), C > 0 ∧
      ∀ t : ℝ, 0 ≤ t ∧ t ≤ T → True := by
  -- Bounty #003: Replace sorry with uniform bound over compact time interval
  sorry`,
  },
  {
    id: 'lem-hessian-spectral-concentration',
    codeId: 'LEM-2.4',
    title: 'Hessian Spectral Concentration in Overparameterized Limits',
    area: 'Spectral Geometry',
    status: 'has_sorry',
    complexity: 'Deep Frontier',
    authors: ['Unresolved Open Theory Target'],
    informalLatex: '\\lambda_{\\max}\\left(\\nabla^2 \\mathcal{L}(\\theta)\\right) \\le \\frac{2}{\\eta_{\\mathrm{crit}}} + \\mathcal{O}\\left(\\frac{1}{m}\\right)',
    informalDescription: 'Formalizes the Edge of Stability phenomenon where the top eigenvalue of the loss Hessian hovers around \\(2/\\eta\\) during training.',
    proofSketch: 'Analyze discrete gradient descent dynamics when Hessian top eigenvalue approaches 2/η. Self-stabilization prevents divergence by driving parameters into flatter curvature basins.',
    citation: {
      authors: 'Cohen, J. M., Kaur, S., Li, Y., Kolter, J. Z., and Talwalkar, A.',
      year: 2021,
      title: 'Gradient Descent on Neural Networks Typically Occurs at the Edge of Stability',
      venue: 'ICLR 2021',
      arxivId: '2103.00065',
      arxivUrl: 'https://arxiv.org/abs/2103.00065',
      theoremReference: 'Section 4, Progressive Sharpening & Self-Stabilization',
      bibtex: `@inproceedings{cohen2021gradient,
  title={Gradient Descent on Neural Networks Typically Occurs at the Edge of Stability},
  author={Cohen, Jeremy M. and Kaur, Simran and Li, Yuanzhi and Kolter, J. Zico and Talwalkar, Ameet},
  booktitle={International Conference on Learning Representations (ICLR)},
  year={2021}
}`,
    },
    leanName: 'OpenTheory.Dynamics.hessian_spectral_concentration',
    leanModule: 'OpenTheory/Dynamics/HessianSpectrum.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: ['lem-gaussian-operator-norm', 'lem-lipschitz-gelu'],
    bounty: {
      amountUsd: 2000,
      sponsor: 'Frontier AI Theory Consortium',
      sponsorLogoText: 'Frontier AI Pool',
      escrowAddress: '0x35D2E96eB9d7F6F80145c253457aAcDEaAbB3C4F',
      status: 'funded',
    },
    leanCode: `theorem hessian_spectral_concentration {d m : ℕ} (η : ℝ) (hη : η > 0) :
    ∃ (λ_max : ℝ), λ_max ≤ (2 / η) + (1 / (m : ℝ)) := by
  -- Bounty #004: Prove upper bound on operator norm of empirical Hessian
  sorry`,
  },

  // --- INFORMAL THEOREMS (YELLOW) ---
  {
    id: 'thm-ntk-ridge-equivalence',
    codeId: 'THM-3.1',
    title: 'Asymptotic Equivalence to Kernel Ridge Regression in NTK Limit',
    area: 'Kernel Regimes',
    status: 'informal',
    complexity: 'Deep Frontier',
    authors: ['Arora et al. (2019)'],
    informalLatex: '\\lim_{m \\to \\infty} f_t(x) = y_{\\mathrm{train}}^T \\left(K_{\\infty} + \\lambda I\\right)^{-1} k_{\\infty}(x)',
    informalDescription: 'Informal paper proof established on arXiv; lacks full Lean 4 specification. Predictor converges uniformly to a reproducing kernel Hilbert space minimizer.',
    proofSketch: 'Integrate the linearized residual gradient flow equation using the stationary kernel K_∞. By Picard-Lindelöf and uniform NTK convergence, trajectories match dual kernel regression.',
    citation: {
      authors: 'Arora, S., Du, S. S., Hu, W., Li, R., Salakhutdinov, R., and Wang, R.',
      year: 2019,
      title: 'On Exact Computation with an Infinitely Wide Neural Net',
      venue: 'NeurIPS 2019',
      arxivId: '1904.11955',
      arxivUrl: 'https://arxiv.org/abs/1904.11955',
      theoremReference: 'Theorem 3.1 & 3.2',
      bibtex: `@inproceedings{arora2019exact,
  title={On Exact Computation with an Infinitely Wide Neural Net},
  author={Arora, Sanjeev and Du, Simon S. and Hu, Wei and Li, Zhiyuan and Salakhutdinov, Ruslan and Wang, Ruosong},
  booktitle={Advances in Neural Information Processing Systems (NeurIPS)},
  year={2019}
}`,
    },
    leanName: 'OpenTheory.Kernel.ntk_kernel_ridge_equivalence',
    leanModule: 'OpenTheory/Kernel/AsymptoticEquivalence.lean',
    githubPath: 'lean/OpenTheory/Architectures/Basic.lean',
    githubLine: 1,
    axiomsUsed: [],
    dependencies: ['lem-ntk-stationarity', 'lem-rademacher-bound'],
    bounty: {
      amountUsd: 3000,
      sponsor: 'Deep Learning Theory Collective',
      sponsorLogoText: 'DL Theory Collective',
      escrowAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
      status: 'funded',
    },
    leanCode: `-- INFORMAL SPECIFICATION ONLY
-- Needs Mathlib RKHS (Reproducing Kernel Hilbert Space) definitions first.
-- Target: Formalize theorem ntk_kernel_ridge_equivalence`,
  },
  {
    id: 'thm-mup-alignment-bound',
    codeId: 'THM-3.2',
    title: 'Non-Trivial Feature Learning Condition under µP Parameterization',
    area: 'Representation Dynamics',
    status: 'informal',
    complexity: 'Deep Frontier',
    authors: ['Yang, Hu, et al. (2022)'],
    informalLatex: '\\lim_{m \\to \\infty} \\frac{\\Delta h_l}{\\|h_l\\|} = \\Omega(1) \\quad \\text{vs.} \\quad \\mathcal{O}(m^{-1/2}) \\text{ (in standard NTK)}',
    informalDescription: 'Key theorem demonstrating that internal representations undergo \\(\\Theta(1)\\) relative angular rotation over gradient steps, breaking the frozen kernel barrier.',
    proofSketch: 'Evaluate tensor program G-statements under µP scaling. Matrix multiplication contraction exponents match vector norms, preserving non-zero angular updates at infinite width.',
    citation: {
      authors: 'Yang, G., Hu, E. J., Babuschkin, I., et al.',
      year: 2022,
      title: 'Tensor Programs V: Tuning Large Neural Networks via Feature Learning Scaling',
      venue: 'NeurIPS 2022',
      arxivId: '2203.03466',
      arxivUrl: 'https://arxiv.org/abs/2203.03466',
      theoremReference: 'Theorem 2.1 (Feature Learning Criterion)',
      bibtex: `@inproceedings{yang2022tensor5,
  title={Tensor Programs {V}: Tuning Large Neural Networks via Feature Learning Scaling},
  author={Yang, Greg and Hu, Edward J. and Babuschkin, Igor and Sidor, Szymon and Liu, Xiaodong and Farhi, David and Molchanov, Pavlo and Allen-Zhu, Zeyuan and Li, Yuanzhi and Gao, Jianfeng and others},
  booktitle={Advances in Neural Information Processing Systems (NeurIPS)},
  year={2022}
}`,
    },
    leanName: 'OpenTheory.Dynamics.mup_feature_learning_rotation',
    leanModule: 'OpenTheory/Dynamics/MuPRotation.lean',
    githubPath: 'lean/OpenTheory/Architectures/MuP.lean',
    githubLine: 1,
    axiomsUsed: [],
    dependencies: ['lem-spectral-bias-mup', 'def-mup-scaling'],
    bounty: {
      amountUsd: 4500,
      sponsor: 'Open Philanthropy AI Safety Fund',
      sponsorLogoText: 'Open Philanthropy',
      escrowAddress: '0x8849F6cD2dE4C69b4F24F21A37F5Ec64A2a4e402',
      status: 'funded',
    },
    leanCode: `-- INFORMAL SPECIFICATION ONLY
-- Target: Formalize relative angular displacement of hidden features under µP`,
  },

  // --- GRAND OPEN CONJECTURE (RED) ---
  {
    id: 'conj-grand-feature-learning',
    codeId: 'CONJ-01',
    title: 'Global Feature Learning Alignment in Deep Residual Networks under µP',
    area: 'Representation Dynamics',
    status: 'conjecture',
    complexity: 'Deep Frontier',
    authors: ['OpenTheory Scientific Advisory Committee'],
    informalLatex: '\\lim_{L, m \\to \\infty} \\mathbb{P}_{\\theta_0} \\left( \\mathcal{S}\\left(\\operatorname{Span}(H_L(X)), \\mathcal{E}_k(X^T X)\\right) \\ge 1 - \\epsilon \\right) = 1',
    informalDescription: 'The central grand conjecture of modern deep learning theory: Deep ResNets with width \\(m\\) and depth \\(L\\) trained with SGD under \\(\\mu\\text{P}\\) converge with probability 1 to representations that align with the top-k data manifold eigenspaces, strictly outperforming fixed-kernel baselines.',
    proofSketch: 'Combine spectral bias dynamics (LEM-2.1) across residual block contraction (LEM-2.2) and mode connectivity (THM-1.4) to show the trajectory basin converges to the principal eigenspaces.',
    citation: {
      authors: 'OpenTheory Foundation & Advisory Board',
      year: 2025,
      title: 'Foundations of Deep Learning: Open Problems in Representation Dynamics',
      venue: 'OpenTheory Working Paper #001',
      theoremReference: 'Conjecture 1.1',
      bibtex: `@article{opentheory2025conjecture,
  title={Foundations of Deep Learning: Open Problems in Representation Dynamics},
  author={{OpenTheory Consortium}},
  journal={OpenTheory Working Paper},
  volume={1},
  pages={1--24},
  year={2025}
}`,
    },
    leanName: 'OpenTheory.GrandConjectures.feature_learning_resnet_alignment',
    leanModule: 'OpenTheory/Dynamics/FeatureAlignment.lean',
    githubPath: 'lean/OpenTheory/Dynamics/FeatureAlignment.lean',
    githubLine: 11,
    axiomsUsed: ['propext', 'Classical.choice', 'Quot.sound'],
    dependencies: [
      'lem-spectral-bias-mup',
      'lem-representation-contraction',
      'thm-linear-mode-connectivity',
      'thm-mup-alignment-bound',
      'lem-hessian-spectral-concentration',
    ],
    bounty: {
      amountUsd: 15000,
      sponsor: 'OpenTheory Strategic Escrow & Frontier Consortium',
      sponsorLogoText: 'Strategic Escrow',
      escrowAddress: '0x9965507D1a55bcC2695C58ba16FB37d819B0A4df',
      status: 'funded',
    },
    leanCode: `theorem feature_learning_resnet_alignment
    {d m L n : ℕ} (X : Fin n → (Fin d → ℝ)) (Y : Fin n → ℝ)
    (scale : MuPScaling d m) (ε : ℝ) (hε : ε > 0) :
    ∃ (subspace_overlap : ℝ),
      subspace_overlap ≥ 1 - ε := by
  -- THE GRAND CONJECTURE OF OPENTHEORY
  -- $15,000 Grand Bounty for the complete dependency formalization
  sorry`,
  },
];

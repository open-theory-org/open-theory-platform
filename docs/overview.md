# The OpenTheory research map

OpenTheory organizes deep learning theory as two linked spaces. The platform draws both from a single knowledge graph.

## 1. Assumption space: what we assume

A learning problem is a point in the product of six axes:

| Axis | Object | Examples |
|---|---|---|
| Task | $K(dy\mid x)$ | algebraic, relational, geometric, analytic, symmetric, spectral, dimensional, compositional, computational, probabilistic, dynamical, causal |
| Population | $P_X$ | support, density, dependence, invariance, manifold support, tails, mixtures, drift |
| Sampling | $\mathsf D_n$ | dependence, randomization, coverage, balance, arrangement, selection, adaptivity, observation |
| Architecture | $\mathcal F$ | family, activation, parameterization, scale |
| Algorithm | $\mathcal A_t$ | initialization, optimizer, regularization, compute |
| Objective | $\ell$ | prediction, likelihood, reconstruction, reward |

Each axis is a tree of progressively stronger assumptions, e.g. *Groups → Finite → Abelian → Cyclic → Prime cyclic ℤ/pℤ → modular addition mod 97*.

- **Instance**: a point (a fully specified problem, such as an empirical benchmark).
- **Family**: a region.
- **Theorem**: a guarantee valid over a region.
- **Generalizing a theorem**: extending it to a larger region.

The catalogue is extensible. It is a proposed ontology, not a proven exhaustive one, and whether a small sufficient set of primitives exists is itself an open problem (OP.001).

## 2. Theorem space: what we prove

Six permanent theorem families. T1–T5 characterize learning within a family. T6 connects families.

| | Family | Question | Target |
|---|---|---|---|
| T1 | Identifiability | What can be inferred? | distinguishability of tasks from the data law |
| T2 | Approximation | What can be represented? | $\inf_{f\in\mathcal F}(R_P(f)-R_P^*)$ |
| T3 | Training | What does optimization discover? | $\operatorname{Law}(U_{0:t}\mid S)$ |
| T4 | Statistics | What guarantees hold? | $\Pr(R_P(f_t)-R_P^*\le\Phi)\ge1-\delta$ |
| T5 | Fundamental limits | What resources are necessary? | $\inf_{\mathcal A}\sup_{P}\mathbb E[\mathcal E_t]$ |
| T6 | Universality | How do T1–T5 extend and compose? | T1–T5 on $\mathfrak L$ ⇒ T1–T5 on $\mathfrak L'\supseteq\mathfrak L$ |

On the map, each family is nested by the task assumptions of its results. Moving inward means stronger assumptions and sharper, narrower results. Moving outward is the direction of progress.

## 3. Research stages

Prove T1–T5 for a stage, then use T6 to move outward: prime cyclic → cyclic → abelian → finite groups → algebraic structures → geometric → compositional → general. A result is placed in the most specific stage whose region contains its task assumption.

## 4. Views

| Route | View | Answers |
|---|---|---|
| `/` | The map: the assumption space above the theorem space in one zoomable treemap, with the proof graph drawn on it | What exists, where does a result apply, what does it depend on? |
| `/` → search → *Find a theorem* | Popup: describe your problem, get the results that hold there and the nearby ones with what they lack | Which known results apply to my problem? |
| `/problems` | Targets · Matrix · Timeline | What is open, where are the gaps, where are we? |
| `/theorems/[id]` | Theorem card | The full specification of one result. |
| `/api/registry` | JSON | The whole graph, for scripts and agents. |

## 5. Editing the registry

The assumption space and the results come from the core repo's atlas, not from this repo. `npm run sync:atlas` reads `atlas/` and `blueprint/` in [open-theory-org/open-theory](https://github.com/open-theory-org/open-theory) and writes `content/atlas.json` and `content/formal/status.json`. The `Sync atlas` workflow runs it every hour and commits any change, which redeploys the site. The registry is validated when it loads, so a broken reference fails `npm run build`.

- **Add an assumption or a result:** add a card to `atlas/assumptions/<axis>/` or `atlas/theorems/` in the core repo (format: its `atlas/README.md`). Never edit `content/atlas.json` by hand.
  - In the map, an assumption's id is `<axis>.<family>.<card id>`, so a card's `family` becomes its group.
  - A theorem card's `status`: `proved` and `published` show as proved, `sorry` as in progress, `open` as conjectured. A `proved` card is kernel-verified: the core's CI audits its axioms.
  - Generated primitives (from Mathlib and TorchLean) show as one tile per family under *Generated from Mathlib*.
- **Add a stage:** add it to `content/stages.ts`, with the task region it studies once the atlas has cards for it.
- **Add a programme question:** add it to `content/open-problems.ts`.

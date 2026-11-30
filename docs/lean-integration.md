# Lean integration

Proofs live in the Lean 4 core repository, [open-theory-org/open-theory](https://github.com/open-theory-org/open-theory). This platform never runs Lean. It reads the core's **atlas** and its checked blueprint export, and draws them.

```
core repo (Lean 4 + Mathlib)                          this repo
────────────────────────────                          ─────────
atlas/assumptions/<axis>/*.md      ┐
atlas/assumptions/<axis>/generated │                  npm run sync:atlas
atlas/instances/*.md               ├── git clone ──▶    → content/atlas.json          (assumption tree, theorems)
atlas/theorems/*.md                │                    → content/formal/status.json  (Lean status, opentheory.formal/v1)
blueprint/blueprint.json           │                  npm run build  →  site
blueprint/src/references.bib       ┘
```

The core's CI checks every input: `tests/regression/check_atlas.py` checks the cards and their Lean names, `blueprint/export_blueprint.py --check` checks `blueprint.json`, and `audit_axioms.lean` checks the axioms of every blueprint declaration. The sync reads committed files only, so what the map shows is what that CI checked.

## What the sync reads

| Core file | Becomes |
|---|---|
| `atlas/assumptions/<axis>/<id>.md` | An assumption at `<axis>.<family>.<id>`, named by the card's title. `reuses = ["Mathlib: …"]` fills its Mathlib names. |
| `atlas/assumptions/<axis>/generated/*.toml` | One tile per generated primitive at `<axis>.generated.<source>.<family>.<id>`. The map folds each family into one tile until you zoom into it, and gives a family the area of half a hand-written card. |
| `atlas/instances/<id>.md` | An instance at `task.instances.<id>`. |
| `atlas/theorems/<id>.md` | A result with id `<id>`, its `pillar`, its `region` as assumptions and its first Lean name as `lean.decl`. |
| `blueprint/blueprint.json` | A theorem's informal proof sketch (from its `blueprint` label) and its dependencies. Every other blueprint entry (theorem, lemma, corollary, definition) becomes a **proof-library** result with id `<label>` (`lem:x` → `lem-x`), placed by its `\chapter` in `blueprint/src/content.tex`. Library entries carry no pillar or region: only atlas cards say that. |
| `blueprint/src/references.bib` | Literature. `formalizes` is shown as the proof source; `background` and `implements` as background. |

Theorem status:

| Card `status` | Mathematical status | Formal status |
|---|---|---|
| `proved` | proved | `verified`: the core's axiom audit fails a proved declaration that uses `sorryAx` or any axiom beyond `propext`, `Classical.choice` and `Quot.sound` |
| `sorry` | in progress | `sorry` |
| `open` | conjectured | `statement` if it names a Lean declaration |
| `published` | proved (in a paper) | none |

`content/formal/status.json` follows the `opentheory.formal/v1` contract (`lib/schema.ts`, `FormalStatusFile`). `source` and `commit` name the core commit the map was built from. The header shows that commit, and each theorem card links to its declaration at that commit when the sync finds exactly one matching definition in `formal/`.

## Running it

```bash
npm run sync:atlas                                   # clone the core at main
OPENTHEORY_CORE=../open-theory npm run sync:atlas    # a local checkout's committed HEAD
OPENTHEORY_CORE=../open-theory OPENTHEORY_REF=worktree npm run sync:atlas   # uncommitted files: local preview only
```

The sync fails, and leaves the files as they were, when a card names an unknown primitive, blueprint label or reference, or when the core has no atlas at that commit.

The `Sync atlas` workflow (`.github/workflows/sync-atlas.yml`) runs the sync every hour, on demand, or on a `repository_dispatch` of type `atlas-updated`. It builds the site and commits the two files when they change, and the push redeploys the platform.

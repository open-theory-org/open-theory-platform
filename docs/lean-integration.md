# Lean integration

Proofs live in a separate Lean 4 repository (the *core repo*). This platform never runs Lean. It reads one JSON file that the core repo's CI publishes, and shows each result's formal status next to its mathematical status.

```
core repo (Lean 4 + Mathlib)                     this repo
────────────────────────────                     ─────────
lake build                                       content/results.ts      (ids, statements, assumptions)
#print axioms per registry id    ── JSON ──▶     content/formal/status.json
publish opentheory-formal.json                   npm run sync:formal  →  build  →  site
```

## Shared ids

Every registry result has a permanent id (`ALG.ZP.T4.001`) and a planned Lean declaration (`lean.decl`). The core repo tags each declaration with its registry id. A simple convention is a docstring line:

```lean
/-- @[opentheory ALG.ZP.T4.001] Generalization of modular addition. -/
theorem OpenTheory.Cyclic.generalization ... := by
  sorry
```

The core repo's CI collects these tags, runs `#print axioms` on each declaration, and classifies it as follows:

| Status | Meaning |
|---|---|
| `statement` | The statement elaborates; the proof is a placeholder or `admit`. |
| `sorry` | The proof term depends on `sorryAx`. |
| `verified` | The proof elaborates, does not use `sorryAx`, and depends only on `propext`, `Classical.choice` and `Quot.sound`. |

Any other axiom fails the core repo's CI. It must not be published as `verified`.

## The contract: `opentheory.formal/v1`

```json
{
  "schema": "opentheory.formal/v1",
  "source": "https://github.com/<org>/<lean-core-repo>",
  "commit": "a5b8ef2…",
  "toolchain": "leanprover/lean4:v4.x.y",
  "generatedAt": "2026-12-01T10:00:00Z",
  "declarations": {
    "ALG.ZP.T4.001": {
      "decl": "OpenTheory.Cyclic.generalization",
      "status": "sorry",
      "axioms": ["propext", "sorryAx"],
      "file": "OpenTheory/Cyclic/Generalization.lean",
      "line": 42,
      "provedBy": { "author": "Ada Lovelace", "github": "ada", "agent": "claude-opus-5-5", "date": "2026-12-01" }
    }
  }
}
```

- `declarations` is keyed by registry id. Ids missing from the registry are dropped by the sync script and reported.
- `file` and `line` are relative to `source` at `commit`. The theorem card links straight to that line.
- `provedBy` is optional. It comes from the `% proved-by: {json}` line that the core repo's `commit_proof` writes next to `\leanok`, and the theorem card shows it as credit.
- A result shows as **Verified** only when its mathematical status is `proved` *and* its formal status is `verified`.

## Syncing

```bash
OPENTHEORY_FORMAL_URL=<raw URL of opentheory-formal.json> npm run sync:formal
```

This rewrites `content/formal/status.json`. Commit the file, or run the sync in this repo's CI before `npm run build`. Until the first sync, `source` is `null` and the header reads "Lean core not linked".

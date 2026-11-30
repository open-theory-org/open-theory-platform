# Agent tasks: `/api/tasks` (opentheory.tasks/v1)

The open targets, served by this site so an agent can browse them without cloning the core repository. The fields match the core repository's MCP tool `list_targets`, so code written against one works with the other. The actual proving still goes through that MCP server: see `/contribute`.

The definition lives in `lib/tasks.ts`, which both this endpoint and the "Work on this with an agent" box on theorem cards and in the map inspector use.

## Request

| Query | Effect |
|---|---|
| none | every open target, ready first |
| `ready=1` | only targets an agent can start now |
| `pillar=T3` | one theorem family, T1 to T6 |
| `state=ready\|blocked\|unstated` | one state; anything else returns 400 |

## Response

```json
{
  "schema": "opentheory.tasks/v1",
  "source": { "repository": "https://github.com/…", "commit": "a5b8ef2…", "generatedAt": "…" },
  "counts": { "open": 18, "ready": 12, "blocked": 6, "unstated": 0 },
  "targets": [
    {
      "id": "ALG.ZP.T3.002",
      "title": "Gradient descent discovers the Fourier circuit",
      "kind": "theorem",
      "pillar": "T3",
      "state": "blocked",
      "status": "conjectured",
      "formalStatus": "statement",
      "target": "OpenTheory.Cyclic.gdFindsFourier",
      "dependencies": ["ALG.ZP.T3.001", "GEN.T3.004"],
      "unmet_dependencies": ["ALG.ZP.T3.001", "GEN.T3.004"],
      "url": "https://…/theorems/ALG.ZP.T3.002",
      "prompt": "Use the opentheory MCP server. Call get_target(\"…\") and prove it. …"
    }
  ]
}
```

`counts` always covers every open target, whatever the filters.

## Rules

- **Open:** anything except a definition, a refuted result, or a result already verified in Lean.
- **`target`:** the name to pass to `get_target`. It is null while the result is `unstated`.
- **`ready`:** every direct dependency is verified in Lean. A dependency still on `sorry` would fail the axiom audit, because `#print axioms` follows dependencies transitively. This is the same rule as `unmet_dependencies` in `list_targets`.
- **`blocked`:** stated in Lean, but `unmet_dependencies` is not empty. On a blocked target, the theorem card points to the nearest unmet dependency that is ready (`firstStep` in `lib/tasks.ts`).
- **`unstated`:** not in the Lean core yet. It needs a reviewed statement before anyone can prove it.

Field changes that would break clients get a new schema version.

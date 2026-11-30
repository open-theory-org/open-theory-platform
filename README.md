# OpenTheory Theory Map

A map of deep learning theory. The site draws two linked spaces: the **assumption space** (task, population, sampling, architecture, algorithm, objective) and the **theorem space** (T1 Identifiability, T2 Approximation, T3 Training, T4 Statistics, T5 Fundamental limits, T6 Universality). Every view is generated from one typed knowledge graph.

Proofs live in a separate Lean 4 core repository. This site reads the formal status that repository publishes and never runs Lean itself.

## Views

- **Map** (`/`): one D3 treemap with the assumption space on top and the theorem space (T1–T6 as columns) in a band below, and the proof graph drawn on it. Pan and zoom freely; labels appear as blocks grow. Select a result to draw what it assumes and depends on. Select an assumption to draw every result that applies to it. The search bar finds any result or assumption by name; its **Find a theorem** popup lets you describe your problem (in words, or by picking assumptions on the six axes) and lists the results whose hypotheses it satisfies, then nearby results with what each one is missing.
- **Open problems** (`/problems`): three views of what is still open. **Targets** lists open results and their unproved prerequisites. **Matrix** shows research stages × T1–T6. **Timeline** shows stages, milestones and the cited literature.
- **Theorem cards** (`/theorems/[id]`): assumptions, statement, dependencies, generalization path, literature and Lean status.

## Develop

```bash
npm install
npm run dev        # http://localhost:3000/platform
npm run build      # also validates every reference in the registry
```

## Deploy

The platform is served at **open-theory.org/platform**. It is its own Vercel project, built with `basePath: '/platform'` (`lib/site.ts`). The website's Vercel project (`open-theory-website`, `vercel.json`) rewrites `/platform` and `/platform/*` to this project's production domain, so both share one domain.

- Vercel project: import this repo, framework Next.js, default build command.
- Environment: `SITE_URL=https://open-theory.org`, so absolute links in `/api/tasks` point to the public site rather than this project's own domain.
- If this project's production domain is not `open-theory-platform.vercel.app`, update the two rewrites in the website's `vercel.json`.
- Links to the website from here are plain `<a href="https://open-theory.org/…">`, not `<Link>`: it is a different app.

## Layout

```
content/            the knowledge graph (edit here)
  assumptions.ts    six-axis assumption tree
  results.ts        definitions, theorems, conjectures; ids shared with the Lean core repo
  stages.ts         research stages and milestones
  open-problems.ts  programme-level questions
  pillars.ts        T1–T6 and axis metadata
  formal/status.json  formal status, synced from the Lean core repo
lib/                registry (indexes, validation, derived relations), tree and edge builders
components/map      map canvas (layout, camera, graph overlay), inspector
components/problems targets, matrix, timeline
components/ui       design-system primitives
app/(map)/          the map (full-height shell)
app/(site)/         open problems, theorem cards, design system
```

## Docs

- [docs/overview.md](docs/overview.md): the research framework, and how to edit the registry
- [docs/lean-integration.md](docs/lean-integration.md): the `opentheory.formal/v1` contract with the Lean core repo
- [docs/design-system.md](docs/design-system.md): tokens, components and data-view patterns

## License

Apache-2.0

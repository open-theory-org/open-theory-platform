import { FORMAL, FORMAL_LINKED, allResults, displayStatus, formalDeclaration, formalStatus, getResult } from './registry';
import type { FormalStatus, Pillar, Result, ResultKind } from './schema';

/**
 * Agent tasks: what an agent connected to the core repo's MCP server can work on.
 *
 * Mirrors the MCP tool `list_targets` (interfaces/mcp in open-theory) so code written against
 * one works against the other: a target is open until it is verified in Lean, and it is ready
 * when every direct dependency is verified. A dependency still on `sorry` would make the
 * axiom audit fail, since `#print axioms` is transitive. Served at /api/tasks.
 */

export const TASKS_SCHEMA = 'opentheory.tasks/v1';

export type TaskState =
  /** Every direct dependency is verified: an agent can start now. */
  | 'ready'
  /** Stated in Lean, but some dependency is not verified yet. */
  | 'blocked'
  /** Not stated in the Lean core yet: it needs a reviewed statement before anyone can prove it. */
  | 'unstated';

export interface Task {
  id: string;
  title: string;
  kind: ResultKind;
  pillar: Pillar | null;
  state: TaskState;
  /** Mathematical status (on paper). */
  status: Result['status'];
  formalStatus: FormalStatus;
  /** The name to pass to `get_target`: the Lean declaration. Null while unstated. */
  target: string | null;
  dependencies: string[];
  unmet_dependencies: string[];
}

function leanName(r: Result): string | null {
  return formalDeclaration(r.id)?.decl ?? r.lean?.decl ?? null;
}

function isVerified(id: string): boolean {
  return formalStatus(id) === 'verified';
}

/** Stated in Lean: the core repo reports the declaration, or (before it is linked) the card names one. */
function isStated(r: Result): boolean {
  return FORMAL_LINKED ? formalStatus(r.id) !== 'none' : Boolean(r.lean?.decl);
}

/** The task for a result, or null when there is nothing to prove: a definition, refuted or already verified. */
export function taskFor(r: Result): Task | null {
  if (r.kind === 'definition' || r.status === 'refuted' || displayStatus(r) === 'verified') return null;
  const dependencies = r.dependsOn ?? [];
  const unmet = dependencies.filter((d) => !isVerified(d));
  const stated = isStated(r);
  return {
    id: r.id,
    title: r.title,
    kind: r.kind,
    pillar: r.pillar ?? null,
    state: !stated ? 'unstated' : unmet.length ? 'blocked' : 'ready',
    status: r.status,
    formalStatus: formalStatus(r.id),
    target: stated ? leanName(r) : null,
    dependencies,
    unmet_dependencies: unmet,
  };
}

const STATE_ORDER: TaskState[] = ['ready', 'blocked', 'unstated'];

/** All open tasks, ready first (the order `list_targets` uses). */
export function allTasks(): Task[] {
  return allResults()
    .map(taskFor)
    .filter((t): t is Task => t !== null)
    .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || a.id.localeCompare(b.id));
}

/**
 * Where to start on a blocked task: the nearest unmet dependency that is itself ready,
 * searching breadth-first through unmet dependencies. Null if the chain bottoms out in
 * something not yet stated.
 */
export function firstStep(task: Task): Task | null {
  if (task.state === 'ready') return task;
  const seen = new Set<string>([task.id]);
  const queue = [...task.unmet_dependencies];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const r = getResult(id);
    const t = r ? taskFor(r) : null;
    if (!t) continue;
    if (t.state === 'ready') return t;
    queue.push(...t.unmet_dependencies);
  }
  return null;
}

/** The prompt a contributor pastes into their agent. Mentions every MCP tool the loop uses. */
export function agentPrompt(target: string): string {
  return [
    `Use the opentheory MCP server. Call get_target("${target}") and prove it.`,
    'Check each attempt with check_proof until it passes,',
    'then call commit_proof with agent set to your model name.',
  ].join(' ');
}

export function counts(tasks: Task[]) {
  return {
    open: tasks.length,
    ready: tasks.filter((t) => t.state === 'ready').length,
    blocked: tasks.filter((t) => t.state === 'blocked').length,
    unstated: tasks.filter((t) => t.state === 'unstated').length,
  };
}

export const TASKS_SOURCE = { repository: FORMAL.source, commit: FORMAL.commit, generatedAt: FORMAL.generatedAt };

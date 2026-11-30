import type { NextRequest } from 'next/server';
import { BASE_PATH, siteOrigin } from '@/lib/site';
import { TASKS_SCHEMA, TASKS_SOURCE, agentPrompt, allTasks, counts, type TaskState } from '@/lib/tasks';

/**
 * Open targets for agents, without cloning the core repo. Same fields as the MCP tool
 * `list_targets`, plus `url` (the theorem card) and `prompt` (what to tell an agent).
 *
 *   GET /api/tasks                 every open target, ready first
 *   GET /api/tasks?ready=1         only those an agent can start now
 *   GET /api/tasks?pillar=T3       one theorem family (T1…T6)
 *   GET /api/tasks?state=unstated  targets that still need a Lean statement
 *
 * Contract: docs/agent-tasks.md (opentheory.tasks/v1).
 */
const STATES: TaskState[] = ['ready', 'blocked', 'unstated'];

export function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const ready = q.get('ready');
  const pillar = q.get('pillar');
  const state = q.get('state');

  if (state && !STATES.includes(state as TaskState)) {
    return Response.json({ error: `state must be one of ${STATES.join(', ')}` }, { status: 400 });
  }

  const all = allTasks();
  const targets = all
    .filter((t) => !(ready === '1' || ready === 'true') || t.state === 'ready')
    .filter((t) => !pillar || t.pillar === pillar.toUpperCase())
    .filter((t) => !state || t.state === state)
    .map((t) => ({
      ...t,
      url: new URL(`${BASE_PATH}/theorems/${encodeURIComponent(t.id)}`, siteOrigin(request.nextUrl.origin)).toString(),
      prompt: t.target ? agentPrompt(t.target) : null,
    }));

  return Response.json({ schema: TASKS_SCHEMA, source: TASKS_SOURCE, counts: counts(all), targets });
}

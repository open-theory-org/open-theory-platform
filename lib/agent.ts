import { displayStatus, getResult, type DisplayStatus } from './registry';
import { agentPrompt, firstStep, taskFor } from './tasks';

/** A result as a row of a list: enough to draw it and select it. */
export interface Row {
  id: string;
  title: string;
  status: DisplayStatus;
}

export function row(id: string): Row {
  const r = getResult(id);
  return { id, title: r?.title ?? id, status: r ? displayStatus(r) : 'unexplored' };
}

/** What "Work on this with an agent" shows for a result, or null when there is nothing to do. */
export interface AgentInfo {
  state: 'unstated' | 'ready' | 'blocked';
  /** The prompt for a ready target. */
  prompt?: string;
  /** For a blocked target: what is not verified yet, and the first dependency an agent can start. */
  unmet?: Row[];
  step?: { title: string; prompt: string } | null;
}

export function agentInfo(id: string): AgentInfo | null {
  const r = getResult(id);
  const task = r ? taskFor(r) : null;
  if (!task) return null;
  if (task.state === 'unstated') return { state: 'unstated' };
  if (task.state === 'ready') return { state: 'ready', prompt: agentPrompt(task.target!) };
  const step = firstStep(task);
  return {
    state: 'blocked',
    unmet: task.unmet_dependencies.map(row),
    step: step ? { title: step.title, prompt: agentPrompt(step.target!) } : null,
  };
}

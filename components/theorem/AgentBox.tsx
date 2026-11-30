'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Button, StatusGlyph, cn } from '@/components/ui';
import { displayStatus, getResult } from '@/lib/registry';
import { agentPrompt, firstStep, taskFor } from '@/lib/tasks';

/**
 * "Work on this with an agent": the prompt to paste into an agent connected to the core
 * repo's MCP server. On a blocked target it points at the first dependency an agent can
 * actually start. Renders nothing for definitions and verified results.
 *
 * `onOpen` lets the map inspector select a result in place; elsewhere results are links.
 */
export function AgentBox({ id, onOpen, className }: { id: string; onOpen?: (id: string) => void; className?: string }) {
  const r = getResult(id);
  const task = r ? taskFor(r) : null;
  if (!task) return null;

  const ref = (rid: string): ReactNode => {
    const d = getResult(rid);
    const body = (
      <>
        <StatusGlyph status={d ? displayStatus(d) : 'unexplored'} size={11} className="mt-[3px]" />
        <span className="min-w-0">{d?.title ?? rid}</span>
      </>
    );
    const cls = 'flex items-start gap-2 py-0.5 text-left text-note hover:opacity-60';
    return onOpen ? (
      <button key={rid} type="button" onClick={() => onOpen(rid)} className={cls}>
        {body}
      </button>
    ) : (
      <Link key={rid} href={`/theorems/${encodeURIComponent(rid)}`} className={cls}>
        {body}
      </Link>
    );
  };

  const step = firstStep(task);

  return (
    <section aria-label="Work on this with an agent" className={cn('flex flex-col gap-3 bg-well p-5', className)}>
      <p className="m-0 text-note font-medium">Work on this with an agent</p>

      {task.state === 'unstated' ? (
        <p className="m-0 text-note text-ink-2">
          Not stated in Lean yet. Before anyone can prove it, someone has to write the Lean statement and a maintainer has to review it.{' '}
          <Link href="/contribute#other-contributions" className="ot-link-line hover:text-ink">
            How to propose one
          </Link>
          .
        </p>
      ) : task.state === 'ready' ? (
        <>
          <p className="m-0 text-note text-ink-2">Ready: every dependency is verified in Lean. Paste this into your agent.</p>
          <PromptCopy prompt={agentPrompt(task.target!)} />
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="m-0 text-note text-ink-2">
              Blocked until {task.unmet_dependencies.length === 1 ? 'this dependency is' : `these ${task.unmet_dependencies.length} dependencies are`} verified in
              Lean:
            </p>
            {task.unmet_dependencies.map(ref)}
          </div>
          {step ? (
            <>
              <p className="m-0 text-note text-ink-2">Start with {step.title}, which is ready:</p>
              <PromptCopy prompt={agentPrompt(step.target!)} />
            </>
          ) : (
            <p className="m-0 text-note text-ink-3">None of them can be started yet: the chain reaches something not stated in Lean.</p>
          )}
        </>
      )}

      <Link href="/contribute" className="ot-link-line w-fit text-note text-ink-3 hover:text-ink">
        Connect an agent
      </Link>
    </section>
  );
}

function PromptCopy({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked (insecure context or permission): the text stays selectable.
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <pre className="m-0 overflow-x-auto bg-paper p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{prompt}</pre>
      <Button size="sm" variant="outline" onClick={copy} className="w-fit" aria-live="polite">
        {copied ? 'Copied' : 'Copy prompt'}
      </Button>
    </div>
  );
}

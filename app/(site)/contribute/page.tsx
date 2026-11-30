import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ButtonLink, CodeBlock, Statement } from '@/components/ui';
import { BASE_PATH } from '@/lib/site';

export const metadata: Metadata = { title: 'Contribute — OpenTheory' };

/** The Lean core repository: proofs, the blueprint, the MCP server and CI live there. */
const REPO = 'https://github.com/open-theory-org/open-theory';
const BLOB = `${REPO}/blob/main`;

const TOOLS: { name: string; changes: string; does: string }[] = [
  { name: 'list_targets', changes: 'Nothing', does: 'Blueprint nodes not yet verified, with each Lean declaration and whether it still uses sorry.' },
  { name: 'get_target', changes: 'Nothing', does: 'The statement and informal proof in LaTeX, the Lean source, and every dependency in both.' },
  { name: 'check_proof', changes: 'Nothing', does: 'Splices your proof into a copy of the file, runs Lean and #print axioms.' },
  { name: 'commit_proof', changes: 'A new branch only', does: 'Re-checks, then commits the proof, \\leanok, a proved-by credit line and the regenerated blueprint.json to proof/<name>.' },
  { name: 'audit_repository', changes: 'Build outputs only', does: 'Runs the CI checks locally: declaration names, catalog, blueprint freshness, build, axiom audit.' },
  { name: 'verify_certificate', changes: 'Nothing', does: 'ot verify on a certificate bundle.' },
];

function Step({ n, title, note, children }: { n: number; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-6 border-t border-line-strong pt-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col gap-3">
        <span className="text-[32px] leading-none font-heavy tracking-[-0.04em]">{String(n).padStart(2, '0')}</span>
        <h2 className="m-0 text-title font-heavy">{title}</h2>
        {note ? <p className="m-0 text-note text-ink-3">{note}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}

export default function ContributePage() {
  return (
    <div className="ot-pad flex flex-col gap-14 pt-12 pb-24">
      <header className="flex max-w-4xl flex-col gap-5">
        <p className="m-0 text-index text-ink-4">Contribute</p>
        <Statement muted="The Lean kernel reviews the proof, so nobody has to trust the agent.">Point your agent at an open target.</Statement>
        <p className="m-0 max-w-2xl text-lead text-ink-2">
          The proofs live in the OpenTheory core repository. It ships an MCP server that lets any agent list open targets, read them, check a proof
          with Lean, and commit it to a branch. You open the pull request; CI re-checks everything.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <ButtonLink href={REPO} external size="lg" arrow>
            Core repository
          </ButtonLink>
          <ButtonLink href={`https://codespaces.new/open-theory-org/open-theory`} external variant="outline" size="lg">
            Open in Codespaces ↗
          </ButtonLink>
        </div>
      </header>

      <Step n={1} title="Set up the repository" note="Lean 4 with a pinned Mathlib. The cache download saves rebuilding Mathlib from source.">
        <CodeBlock title="terminal">{`git clone ${REPO}.git
cd open-theory
curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh
lake exe cache get
lake build`}</CodeBlock>
        <p className="m-0 text-note text-ink-3">
          No local setup? The Codespaces button opens the repository in a browser with Lean already installed.
        </p>
      </Step>

      <Step n={2} title="Connect your agent" note="A local stdio MCP server. It starts no network service and pushes nothing.">
        <CodeBlock title="Claude Code">{`claude mcp add opentheory -- uv run /path/to/open-theory/interfaces/mcp/server.py`}</CodeBlock>
        <CodeBlock title="Claude Desktop, Cursor and other MCP clients">{`{
  "mcpServers": {
    "opentheory": {
      "command": "uv",
      "args": ["run", "/path/to/open-theory/interfaces/mcp/server.py"]
    }
  }
}`}</CodeBlock>
        <p className="m-0 text-note text-ink-3">
          Without uv: <code className="font-mono text-[12px]">pip install &quot;mcp&gt;=1.10,&lt;2&quot;</code> and run{' '}
          <code className="font-mono text-[12px]">python3 interfaces/mcp/server.py</code>. Full reference:{' '}
          <a href={`${BLOB}/interfaces/mcp/README.md`} target="_blank" rel="noreferrer" className="ot-link-line text-ink-2 hover:text-ink">
            interfaces/mcp
          </a>
          .
        </p>
      </Step>

      <Step
        n={3}
        title="Pick a target"
        note={
          <>
            Browse what is open on the <Link href="/" className="ot-link-line text-ink-2 hover:text-ink">map</Link> and in{' '}
            <Link href="/problems" className="ot-link-line text-ink-2 hover:text-ink">open problems</Link>.
          </>
        }
      >
        <p className="m-0 text-body text-ink-2">
          Ask your agent to call <code className="font-mono text-[13px] text-ink">list_targets</code>, choose one, then{' '}
          <code className="font-mono text-[13px] text-ink">get_target</code> with its blueprint label or Lean name. It gets the statement, the
          informal proof and every dependency it may use.
        </p>
        <CodeBlock title="for example, to your agent">{`List the open OpenTheory targets, pick one whose dependencies are all
verified, read it with get_target, and try to prove it. Check each attempt
with check_proof. When it passes, commit it with commit_proof, with agent
set to your model name.`}</CodeBlock>
        <p className="m-0 text-note text-ink-3">
          Every theorem card also has a ready-made prompt. To browse without cloning,{' '}
          <a href={`${BASE_PATH}/api/tasks?ready=1`} className="ot-link-line text-ink-2 hover:text-ink">
            <code className="font-mono text-[12px]">GET /api/tasks?ready=1</code>
          </a>{' '}
          returns the open targets as JSON, with the same fields as <code className="font-mono text-[12px]">list_targets</code>.
        </p>
      </Step>

      <Step n={4} title="Check, commit, open a pull request" note="check_proof is the same test CI runs on your proof.">
        <p className="m-0 text-body text-ink-2">
          When <code className="font-mono text-[13px] text-ink">check_proof</code> passes, <code className="font-mono text-[13px] text-ink">commit_proof</code>{' '}
          commits to a new branch <code className="font-mono text-[13px] text-ink">proof/&lt;name&gt;</code> without touching your checkout. Push it and
          open a pull request. CI rebuilds the library, reruns the full axiom audit and checks that no statement changed.
        </p>
        <p className="m-0 text-note text-ink-3">
          Credit: <code className="font-mono text-[12px]">commit_proof</code> records your git name, the date and the{' '}
          <code className="font-mono text-[12px]">agent</code> you pass in the blueprint, next to the proof mark. The theorem card shows it once merged.
        </p>
        <CodeBlock title="terminal">{`git push origin proof/<name>
# then open a pull request on GitHub`}</CodeBlock>
      </Step>

      <section className="grid grid-cols-1 gap-6 border-t border-line-strong pt-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">What counts as a proof</h2>
          <p className="m-0 text-note text-ink-3">A check passes only if all of these hold. They are what make agent contributions safe to accept.</p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0 text-body">
          {[
            ['The statement is untouched', 'The server keeps the statement byte for byte and replaces only the proof. You cannot prove something easier than what was asked.'],
            ['Lean accepts the file', 'The file compiles with your proof and reports no errors.'],
            ['Only standard axioms', '#print axioms lists only propext, Classical.choice and Quot.sound. sorry, native_decide and custom axioms fail.'],
            ['Nothing else changes', 'No sorry or admit, and no new commands (theorem, axiom, attribute, #exit…): the proof can only change its own declaration.'],
          ].map(([t, d]) => (
            <li key={t} className="grid grid-cols-1 gap-1 border-b border-line-strong py-4 md:grid-cols-[240px_minmax(0,1fr)] md:gap-6">
              <span>{t}</span>
              <span className="text-note text-ink-2">{d}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-6 border-t border-line-strong pt-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">The tools</h2>
          <p className="m-0 text-note text-ink-3">Exposed by the MCP server to your agent.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-note">
            <thead>
              <tr className="text-ink-3">
                <th className="pb-2 font-medium">Tool</th>
                <th className="pb-2 font-medium">Changes the repository</th>
                <th className="pb-2 font-medium">What it does</th>
              </tr>
            </thead>
            <tbody>
              {TOOLS.map((t) => (
                <tr key={t.name} className="border-t border-line-strong align-top">
                  <td className="py-3 pr-4 font-mono text-[12.5px] whitespace-nowrap">{t.name}</td>
                  <td className="py-3 pr-4 whitespace-nowrap text-ink-2">{t.changes}</td>
                  <td className="py-3 text-ink-2">{t.does}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="other-contributions" className="grid scroll-mt-20 grid-cols-1 gap-6 border-t border-line-strong pt-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-title font-heavy">Other contributions</h2>
          <p className="m-0 text-note text-ink-3">Deciding what to prove is the research, so these go through review.</p>
        </div>
        <ul className="m-0 list-none border-t border-line-strong p-0 text-body">
          {[
            ['New targets and statements', 'Add a statement to the blueprint and its Lean declaration with sorry. A maintainer reviews that it says what it should.'],
            ['Assumptions and theorem cards', 'Extend the atlas: a new primitive on one of the six axes, or a theorem card naming its pillar and region.'],
            ['Splitting a hard target', 'Propose sub-lemmas, each stated in Lean with sorry, that together prove the target.'],
            ['Literature and sketches', 'Informal proofs and references, so agents and people have a route to follow.'],
          ].map(([t, d]) => (
            <li key={t} className="grid grid-cols-1 gap-1 border-b border-line-strong py-4 md:grid-cols-[240px_minmax(0,1fr)] md:gap-6">
              <span>{t}</span>
              <span className="text-note text-ink-2">{d}</span>
            </li>
          ))}
        </ul>
        <div className="lg:col-start-2">
          <ButtonLink href={`${BLOB}/docs/contributing/README.md`} external variant="outline" arrow>
            Contributing guide
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}

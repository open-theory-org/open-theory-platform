import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ButtonLink, Chip, CodeBlock, StatusGlyph, StatusMark } from '@/components/ui';
import { RichText, Tex } from '@/components/math/Tex';
import { AgentBox } from '@/components/theorem/AgentBox';
import { agentInfo } from '@/lib/agent';
import {
  AXIS_IDS,
  FORMAL,
  FORMAL_LABEL,
  allResults,
  blockers,
  dependents,
  displayStatus,
  formalDeclaration,
  formalStatus,
  generalizationPath,
  generalizedBy,
  getAssumption,
  getResult,
  pillarMeta,
  stageOf,
} from '@/lib/registry';
import type { Result } from '@/lib/schema';

export function generateStaticParams() {
  return allResults().map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = getResult(decodeURIComponent((await params).id));
  return { title: r ? `${r.id} ${r.title} — OpenTheory` : 'Not found — OpenTheory' };
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-3 border-t border-line-strong pt-5 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
      <h2 className="m-0 text-note font-medium text-ink-3">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function ResultRow({ r }: { r: Result }) {
  return (
    <Link href={`/theorems/${encodeURIComponent(r.id)}`} className="flex items-start gap-2.5 py-1 hover:opacity-60">
      <StatusGlyph status={displayStatus(r)} className="mt-1" />
      <span className="font-mono text-[12px] text-ink-3 whitespace-nowrap">{r.id}</span>
      <span>{r.title}</span>
    </Link>
  );
}

export default async function TheoremPage({ params }: { params: Promise<{ id: string }> }) {
  const r = getResult(decodeURIComponent((await params).id));
  if (!r) notFound();

  const st = displayStatus(r);
  const deps = (r.dependsOn ?? []).map((d) => getResult(d)!);
  const users = dependents(r.id);
  const gens = (r.generalizes ?? []).map((d) => getResult(d)!);
  const genBy = generalizedBy(r.id);
  const blocked = blockers(r.id);
  const path = generalizationPath(r);
  const stage = stageOf(r);
  const decl = formalDeclaration(r.id);
  const fs = formalStatus(r.id);
  const sourceUrl = decl?.file && FORMAL.source && FORMAL.commit ? `${FORMAL.source}/blob/${FORMAL.commit}/${decl.file}${decl.line ? `#L${decl.line}` : ''}` : null;
  const assumptions = [...r.assumptions].sort(
    (a, b) => AXIS_IDS.indexOf(a.split('.')[0] as never) - AXIS_IDS.indexOf(b.split('.')[0] as never),
  );

  return (
    <article className="ot-pad grid grid-cols-1 gap-12 pt-12 pb-24 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex flex-col gap-5">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-note text-ink-3">
            <Link href={`/?select=${encodeURIComponent(r.id)}`} className="hover:text-ink">
              Map
            </Link>
            <span aria-hidden>/</span>
            <span>{r.pillar ? `${r.pillar} · ${pillarMeta(r.pillar).name}` : r.chapter ? `Proof library · ${r.chapter}` : 'Foundations'}</span>
          </nav>
          <p className="m-0 text-index text-ink-4 capitalize">{r.kind} {r.id}</p>
          <h1 className="m-0 max-w-4xl text-headline font-heavy">{r.title}</h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <StatusMark status={st} />
            <span className="text-note text-ink-3">Lean: {FORMAL_LABEL[fs]}</span>
            <Chip tone="outline" className="capitalize">{r.kind}</Chip>
          </div>
          {r.summary ? (
            <p className="m-0 max-w-3xl text-lead text-ink-2">
              <RichText>{r.summary}</RichText>
            </p>
          ) : null}
        </header>

        {r.statement ? (
          <div className="overflow-x-auto rounded-figure bg-well px-8 py-7 text-[17px]">
            <p className="m-0 mb-1 text-note text-ink-3">Target statement</p>
            <Tex display>{r.statement}</Tex>
          </div>
        ) : null}

        <Block title="Assumptions">
          {assumptions.length ? (
            <table className="w-full border-collapse text-left text-note">
              <thead>
                <tr className="text-ink-3">
                  <th className="pb-2 font-medium">ID</th>
                  <th className="pb-2 font-medium">Axis</th>
                  <th className="pb-2 font-medium">Assumption</th>
                  <th className="hidden pb-2 font-medium md:table-cell">Mathlib</th>
                </tr>
              </thead>
              <tbody>
                {assumptions.map((a, i) => {
                  const node = getAssumption(a)!;
                  return (
                    <tr key={a} className="border-t border-line">
                      <td className="py-2 pr-4 font-mono text-[12px] text-ink-3">A{i + 1}</td>
                      <td className="py-2 pr-4 text-ink-3 capitalize">{node.axis}</td>
                      <td className="py-2 pr-4">
                        <Link href={`/?select=${encodeURIComponent(a)}`} className="hover:opacity-60">
                          {node.name}
                        </Link>
                      </td>
                      <td className="hidden py-2 font-mono text-[12px] text-ink-2 md:table-cell">{node.mathlib?.join(', ') ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="m-0 text-note text-ink-3">
              {r.chapter && !r.pillar ? 'Not stated: only atlas cards record the region a result covers.' : r.kind === 'definition' ? 'None: a definition of the foundations layer.' : 'None: it holds in every setting.'}
            </p>
          )}
          {r.regionLean === 'statement' ? (
            <p className="m-0 mt-3 text-note text-ink-3">Checked in Lean: the Lean statement is phrased with these assumptions.</p>
          ) : r.regionLean === 'informal' ? (
            <p className="m-0 mt-3 text-note text-ink-3">
              Read from the Lean statement, not checked: the proof is kernel-checked, but this list of assumptions was matched by hand.
            </p>
          ) : null}
        </Block>

        <Block title="Dependencies">
          {deps.length ? deps.map((d) => <ResultRow key={d.id} r={d} />) : <p className="m-0 text-note text-ink-3">To be identified during proof development.</p>}
          {blocked.length ? (
            <p className="mt-3 mb-0 text-note text-ink-3">
              Blocked by {blocked.length} unproved prerequisite{blocked.length > 1 ? 's' : ''}: <span className="font-mono text-[12px] text-ink-2">{blocked.map((b) => b.id).join(', ')}</span>
            </p>
          ) : null}
          {users.length ? (
            <div className="mt-4">
              <p className="m-0 mb-1 text-note text-ink-3">Used by</p>
              {users.map((d) => (
                <ResultRow key={d.id} r={d} />
              ))}
            </div>
          ) : null}
        </Block>

        <Block title="Generalization paths">
          {path.length ? (
            <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
              {path.map((a, i) => (
                <span key={a.id} className="flex items-center gap-2">
                  {i > 0 ? <span className="text-ink-4" aria-hidden>→</span> : null}
                  <Link href={`/?select=${encodeURIComponent(a.id)}`} className={i === 0 ? 'text-ink hover:opacity-60' : 'text-ink-2 hover:text-ink'}>
                    {a.name}
                  </Link>
                </span>
              ))}
            </p>
          ) : (
            <p className="m-0 text-note text-ink-3">No task-structure assumption: already general on the task axis.</p>
          )}
          {gens.length || genBy.length ? (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {gens.length ? (
                <div>
                  <p className="m-0 mb-1 text-note text-ink-3">Extends</p>
                  {gens.map((d) => (
                    <ResultRow key={d.id} r={d} />
                  ))}
                </div>
              ) : null}
              {genBy.length ? (
                <div>
                  <p className="m-0 mb-1 text-note text-ink-3">Extended by</p>
                  {genBy.map((d) => (
                    <ResultRow key={d.id} r={d} />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </Block>

        <Block title="Proof">
          {r.proofSketch ? (
            <p className="m-0 max-w-3xl text-body text-ink-2">
              <RichText>{r.proofSketch}</RichText>
            </p>
          ) : r.status === 'proved' && r.literature?.some((c) => c.role === 'proof') ? (
            <p className="m-0 text-note text-ink-3">Proved in the literature below. Informal sketch to be written.</p>
          ) : (
            <p className="m-0 text-note text-ink-3">To be developed.</p>
          )}
        </Block>

        <Block title="Literature">
          {r.literature?.length ? (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {r.literature.map((c, i) => (
                <li key={i} className="flex flex-col gap-1">
                  <span>{c.title}</span>
                  <span className="text-note text-ink-3">
                    {c.authors} · {c.year}
                    {c.venue ? ` · ${c.venue}` : ''}
                    {c.locator ? ` · ${c.locator}` : ''}
                    {c.arxiv ? (
                      <>
                        {' · '}
                        <a href={`https://arxiv.org/abs/${c.arxiv}`} target="_blank" rel="noreferrer" className="ot-link-line hover:text-ink">
                          arXiv:{c.arxiv}
                        </a>
                      </>
                    ) : null}
                  </span>
                  <Chip tone={c.role === 'proof' ? 'ink' : 'outline'} className="w-fit">
                    {c.role === 'proof' ? 'Proof' : c.role === 'background' ? 'Background' : 'Evidence only'}
                  </Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-note text-ink-3">None cited yet.</p>
          )}
        </Block>

        <Block title="Counterexamples">
          {r.contradicts?.length ? (
            r.contradicts.map((d) => <ResultRow key={d} r={getResult(d)!} />)
          ) : (
            <p className="m-0 text-note text-ink-3">None registered.</p>
          )}
        </Block>
      </div>

      <aside className="flex flex-col gap-6 xl:sticky xl:top-20 xl:self-start">
        <AgentBox info={agentInfo(r.id)} />

        <div className="flex flex-col gap-4 bg-well p-5">
          <p className="m-0 text-note font-medium">Lean 4</p>
          <div className="flex flex-col gap-1">
            <span className="text-note text-ink-3">Declaration</span>
            <span className="font-mono text-[12px] break-all">{decl?.decl ?? r.lean?.decl ?? 'Unassigned'}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-note text-ink-3">Formal status</span>
            <span className="text-note">{FORMAL_LABEL[fs]}</span>
          </div>
          {decl?.provedBy ? (
            <div className="flex flex-col gap-1">
              <span className="text-note text-ink-3">Proved by</span>
              <span className="text-note">
                {decl.provedBy.github ? (
                  <a href={`https://github.com/${encodeURIComponent(decl.provedBy.github)}`} target="_blank" rel="noreferrer" className="ot-link-line hover:text-ink">
                    {decl.provedBy.author}
                  </a>
                ) : (
                  decl.provedBy.author
                )}
                {decl.provedBy.agent ? <span className="text-ink-3"> with </span> : null}
                {decl.provedBy.agent ? <span className="font-mono text-[12px]">{decl.provedBy.agent}</span> : null}
              </span>
              <span className="font-mono text-[12px] text-ink-3">{decl.provedBy.date}</span>
            </div>
          ) : null}
          {decl ? (
            <CodeBlock title="#print axioms" className="bg-paper">
              {decl.axioms?.length ? decl.axioms.join('\n') : '-- none reported'}
            </CodeBlock>
          ) : null}
          {sourceUrl ? (
            <ButtonLink href={sourceUrl} external size="sm" variant="outline" arrow>
              View source
            </ButtonLink>
          ) : (
            <p className="m-0 text-note text-ink-3">
              {FORMAL.source ? 'The Lean core repo reports no declaration for this id.' : 'The Lean core repository is not linked yet.'}
            </p>
          )}
        </div>

        <dl className="m-0 grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-2 text-note">
          <dt className="text-ink-3">Family</dt>
          <dd className="m-0">{r.pillar ? `${r.pillar} · ${pillarMeta(r.pillar).name}` : r.chapter ? `Proof library · ${r.chapter}` : 'Foundations'}</dd>
          <dt className="text-ink-3">Stage</dt>
          <dd className="m-0">{stage ? `${stage.id} · ${stage.name}` : '—'}</dd>
          {r.blueprint ? (
            <>
              <dt className="text-ink-3">Blueprint</dt>
              <dd className="m-0 font-mono text-[12px]">{r.blueprint}</dd>
            </>
          ) : null}
          {r.registered ? (
            <>
              <dt className="text-ink-3">Registered</dt>
              <dd className="m-0 font-mono text-[12px]">{r.registered}</dd>
            </>
          ) : null}
        </dl>

        <ButtonLink href={`/?select=${encodeURIComponent(r.id)}`} variant="well" size="sm" arrow>
          Show on map
        </ButtonLink>
      </aside>
    </article>
  );
}

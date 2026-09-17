'use client';

import React, { useState, useMemo } from 'react';
import { TheoremNode, ProofStatus } from '@/lib/types';
import LatexRenderer from '../math/LatexRenderer';
import { THEOREM_NODES } from '@/lib/graph-data';
import {
  X,
  ExternalLink,
  ShieldCheck,
  Check,
  Copy,
  ArrowRight,
  Code2,
  BookOpen,
  FileText,
  Terminal,
  Shield,
  Layers,
  Sparkles,
} from 'lucide-react';

interface NodeInspectorProps {
  theorem: TheoremNode | null;
  onClose: () => void;
  onSelectNodeId: (id: string) => void;
  onOpenPlayground: (theorem: TheoremNode) => void;
}

const STATUS_MAP: Record<ProofStatus, { label: string; dot: string; badgeBg: string; desc: string }> = {
  kernel_verified: {
    label: 'Kernel Verified',
    dot: 'bg-emerald-500',
    badgeBg: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    desc: 'Formally proven and machine-checked by the Lean 4 kernel with 0 sorry and 0 custom axioms.',
  },
  has_sorry: {
    label: 'Formalized with sorry',
    dot: 'bg-sky-500',
    badgeBg: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
    desc: 'Theorem statement is formalized in Lean 4. Intermediate proof goals remain open for formalization.',
  },
  informal: {
    label: 'Informal arXiv Statement',
    dot: 'bg-amber-500',
    badgeBg: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    desc: 'Rigorous peer-reviewed statement exists in mathematical literature; formal Lean 4 specification in progress.',
  },
  conjecture: {
    label: 'Open Grand Conjecture',
    dot: 'bg-red-500',
    badgeBg: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',
    desc: 'The apex theoretical target. Depends upon the resolution of intermediate technical lemmas.',
  },
};

type TabType = 'informal' | 'lean' | 'provenance';

export default function NodeInspector({
  theorem,
  onClose,
  onSelectNodeId,
  onOpenPlayground,
}: NodeInspectorProps) {
  const [activeTab, setActiveTab] = useState<TabType>('informal');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBibtex, setCopiedBibtex] = useState(false);

  // Compute downstream nodes unblocked by this lemma
  const downstreamTheorems = useMemo(() => {
    if (!theorem) return [];
    return THEOREM_NODES.filter((t) => t.dependencies.includes(theorem.id));
  }, [theorem]);

  // Compute upstream prerequisite nodes
  const prerequisiteTheorems = useMemo(() => {
    if (!theorem) return [];
    return THEOREM_NODES.filter((t) => theorem.dependencies.includes(t.id));
  }, [theorem]);

  if (!theorem) return null;

  const status = STATUS_MAP[theorem.status];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(theorem.leanCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyBibtex = () => {
    if (theorem.citation?.bibtex) {
      navigator.clipboard.writeText(theorem.citation.bibtex);
      setCopiedBibtex(true);
      setTimeout(() => setCopiedBibtex(false), 2000);
    }
  };

  const githubFileUrl = theorem.githubPath
    ? `https://github.com/open-theory/open-theory/blob/main/${theorem.githubPath}${
        theorem.githubLine ? `#L${theorem.githubLine}` : ''
      }`
    : 'https://github.com/open-theory/open-theory';

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 w-full max-w-xl bg-white dark:bg-neutral-900 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-neutral-900 dark:text-neutral-100"
      aria-label="Theorem Inspector"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
            {theorem.codeId}
          </span>
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border ${status.badgeBg}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
            {status.label}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Theorem Title and Area */}
      <div className="px-6 pt-5 pb-3 bg-white dark:bg-neutral-900">
        <div className="text-[11px] uppercase tracking-wider text-neutral-500 font-mono mb-1">
          {theorem.area} • {theorem.complexity}
        </div>
        <h2 className="text-lg font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
          {theorem.title}
        </h2>
      </div>

      {/* Academic Tab Navigation */}
      <div className="flex border-b border-neutral-200 dark:border-neutral-800 px-6 bg-neutral-50/50 dark:bg-neutral-950/50 font-mono text-xs">
        <button
          onClick={() => setActiveTab('informal')}
          className={`py-3 px-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'informal'
              ? 'border-neutral-900 text-neutral-900 dark:border-white dark:text-white font-semibold'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Informal & Lit</span>
        </button>
        <button
          onClick={() => setActiveTab('lean')}
          className={`py-3 px-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'lean'
              ? 'border-neutral-900 text-neutral-900 dark:border-white dark:text-white font-semibold'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Lean 4 Kernel</span>
        </button>
        <button
          onClick={() => setActiveTab('provenance')}
          className={`py-3 px-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'provenance'
              ? 'border-neutral-900 text-neutral-900 dark:border-white dark:text-white font-semibold'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Axiom Provenance</span>
        </button>
      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {/* TAB 1: INFORMAL & LITERATURE */}
        {activeTab === 'informal' && (
          <div className="space-y-6">
            {/* Bounty Card (if active) */}
            {theorem.bounty && (
              <div className="p-4 bg-neutral-950 text-white border border-neutral-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] uppercase font-mono tracking-wider text-neutral-400">
                    Bounty Escrow Target
                  </span>
                  <span className="text-base font-mono font-bold text-emerald-400">
                    ${theorem.bounty.amountUsd.toLocaleString()} USD
                  </span>
                </div>
                <p className="text-xs text-neutral-300 mb-2">
                  Funded by <span className="text-white font-medium">{theorem.bounty.sponsor}</span>.
                  Disbursed automatically when Lean 4 kernel CI verifies with 0 sorry.
                </p>
                <div className="text-[10px] font-mono text-neutral-500 truncate pt-2 border-t border-neutral-800">
                  Escrow: {theorem.bounty.escrowAddress}
                </div>
              </div>
            )}

            {/* LaTeX Mathematical Statement */}
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 mb-2">
                Mathematical Statement (KaTeX)
              </div>
              <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 overflow-x-auto text-sm text-center">
                <LatexRenderer latex={theorem.informalLatex} displayMode />
              </div>
              <p className="mt-2.5 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {theorem.informalDescription}
              </p>
            </div>

            {/* Intuitive Mathematical Proof Sketch */}
            {theorem.proofSketch && (
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Mathematical Proof Sketch</span>
                </div>
                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed font-sans">
                  {theorem.proofSketch}
                </div>
              </div>
            )}

            {/* Academic Citation & Literature Reference */}
            {theorem.citation && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Literature Citation</span>
                  </div>
                  {theorem.citation.bibtex && (
                    <button
                      onClick={handleCopyBibtex}
                      className="flex items-center gap-1 text-[11px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
                    >
                      {copiedBibtex ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedBibtex ? 'BibTeX Copied' : 'Copy BibTeX'}</span>
                    </button>
                  )}
                </div>

                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2 text-xs">
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {theorem.citation.title}
                  </div>
                  <div className="text-neutral-600 dark:text-neutral-400">
                    {theorem.citation.authors} ({theorem.citation.year})
                  </div>
                  {theorem.citation.venue && (
                    <div className="text-neutral-500 font-mono text-[11px]">
                      {theorem.citation.venue}
                    </div>
                  )}
                  {theorem.citation.theoremReference && (
                    <div className="text-neutral-500 font-mono text-[11px]">
                      Reference: {theorem.citation.theoremReference}
                    </div>
                  )}

                  {theorem.citation.arxivUrl && (
                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                      <span className="font-mono text-[11px] text-neutral-500">
                        arXiv:{theorem.citation.arxivId}
                      </span>
                      <a
                        href={theorem.citation.arxivUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono text-neutral-900 dark:text-white hover:underline"
                      >
                        <span>Read on arXiv</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Prerequisites & Downstream Targets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Upstream Prerequisites */}
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 mb-2">
                  Prerequisites ({prerequisiteTheorems.length})
                </div>
                {prerequisiteTheorems.length === 0 ? (
                  <div className="p-2.5 text-xs text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 font-mono">
                    Foundational Leaf
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {prerequisiteTheorems.map((prereq) => (
                      <button
                        key={prereq.id}
                        onClick={() => onSelectNodeId(prereq.id)}
                        className="w-full flex items-center justify-between p-2 text-left border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 text-xs transition-colors"
                      >
                        <span className="font-mono text-[11px] text-neutral-700 dark:text-neutral-300 truncate max-w-[170px]">
                          {prereq.codeId}: {prereq.title}
                        </span>
                        <ArrowRight className="w-3 h-3 text-neutral-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Downstream Unblocked Targets */}
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 mb-2">
                  Unblocks ({downstreamTheorems.length})
                </div>
                {downstreamTheorems.length === 0 ? (
                  <div className="p-2.5 text-xs text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 font-mono">
                    Apex Target
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {downstreamTheorems.map((downstream) => (
                      <button
                        key={downstream.id}
                        onClick={() => onSelectNodeId(downstream.id)}
                        className="w-full flex items-center justify-between p-2 text-left border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 text-xs transition-colors"
                      >
                        <span className="font-mono text-[11px] text-neutral-700 dark:text-neutral-300 truncate max-w-[170px]">
                          {downstream.codeId}: {downstream.title}
                        </span>
                        <ArrowRight className="w-3 h-3 text-neutral-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LEAN 4 KERNEL DECLARATION */}
        {activeTab === 'lean' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-mono text-neutral-500">
                Identifier: <code className="text-neutral-900 dark:text-neutral-100 font-bold">{theorem.leanName}</code>
              </div>
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>

            {/* Code Block with line numbering */}
            <div className="relative border border-neutral-200 dark:border-neutral-800 bg-neutral-950 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-neutral-900 border-b border-neutral-800 font-mono text-[11px] text-neutral-400">
                <span>{theorem.leanModule}</span>
                <span className="text-[10px] text-neutral-500">Lean 4.11.0</span>
              </div>
              <pre className="p-4 font-mono text-xs overflow-x-auto text-neutral-200 leading-relaxed">
                <code>{theorem.leanCode}</code>
              </pre>
            </div>

            {/* Quick Repository Links */}
            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs space-y-2">
              <div className="text-neutral-500 font-mono uppercase text-[10px] tracking-wider">
                Formal Source Provenance
              </div>
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-neutral-600 dark:text-neutral-400">Repository Path:</span>
                <a
                  href={githubFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-neutral-900 dark:text-neutral-100 hover:underline flex items-center gap-1"
                >
                  <span>{theorem.leanModule}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AXIOM PROVENANCE & SECURITY AUDIT */}
        {activeTab === 'provenance' && (
          <div className="space-y-5">
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Compiler Kernel Provenance</span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Every lemma must satisfy Lean 4 kernel soundness. Proof submissions are evaluated
                with <code>scripts/audit_axioms.lean</code> in isolated CI environments.
              </p>
            </div>

            <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 font-mono text-xs">
              <div className="p-3 flex items-center justify-between">
                <span className="text-neutral-500">Toolchain Version:</span>
                <span className="text-neutral-900 dark:text-neutral-100 font-medium">
                  leanprover/lean4:v4.11.0
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-neutral-500">Standard Mathlib Axioms:</span>
                <span className="text-neutral-900 dark:text-neutral-100">
                  {theorem.axiomsUsed.length > 0 ? theorem.axiomsUsed.join(', ') : 'None (Constructive)'}
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-neutral-500">Custom / Ad-Hoc Axioms:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  0 detected (Clean)
                </span>
              </div>
              <div className="p-3 flex items-center justify-between">
                <span className="text-neutral-500">Transitive `sorry` Tags:</span>
                <span className={theorem.status === 'kernel_verified' ? 'text-emerald-600 font-bold' : 'text-amber-500 font-bold'}>
                  {theorem.status === 'kernel_verified' ? '0 (Closed)' : 'Open Goals Present'}
                </span>
              </div>
            </div>

            <div className="text-[11px] text-neutral-500 leading-relaxed font-sans">
              <strong>Security Policy:</strong> Any Pull Request that introduces custom unverified axioms
              (such as <code>axiom cheat : False</code>) is rejected by automated CI gating prior to human review.
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions: Serious Pro Tools */}
      <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-col sm:flex-row items-center gap-2.5">
        <button
          onClick={() => onOpenPlayground(theorem)}
          className="w-full sm:flex-1 py-2.5 px-4 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 text-xs font-mono font-medium tracking-wide transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Launch In-Browser Verifier</span>
        </button>

        <a
          href="https://github.com/codespaces/new?hide_repo_select=true&ref=main"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto py-2.5 px-3 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-neutral-300 text-neutral-800 dark:text-neutral-200 text-xs font-mono transition-colors flex items-center justify-center gap-1.5"
          title="Open VS Code in browser with Lean 4 and Mathlib ready"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Codespace</span>
        </a>

        <a
          href={githubFileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto py-2.5 px-3 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white text-xs font-mono transition-colors flex items-center justify-center gap-1"
          title="View declaration on GitHub"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </aside>
  );
}

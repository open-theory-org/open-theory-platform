'use client';

import React, { useState } from 'react';
import Header from '@/components/layout/Header';
import MathGraph from '@/components/graph/MathGraph';
import BountyBoard from '@/components/bounties/BountyBoard';
import AxiomAuditorSpec from '@/components/spec/AxiomAuditorSpec';
import LeanPlayground from '@/components/verifier/LeanPlayground';
import { THEOREM_NODES } from '@/lib/graph-data';
import { ArrowRight, Code2, ShieldCheck, Terminal, Layers } from 'lucide-react';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'blueprint' | 'bounties' | 'spec' | 'playground'>('blueprint');
  const [isStandalonePlaygroundOpen, setIsStandalonePlaygroundOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 selection:bg-neutral-900 selection:text-white dark:selection:bg-white dark:selection:text-neutral-900">
      {/* Top Header */}
      <Header activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Minimal Hero Section */}
        <section className="space-y-4 max-w-3xl">
          <div className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
            OpenTheory / Machine-Checked AI Foundations
          </div>

          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
            The verifiable foundation for machine learning.
          </h1>

          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
            A collaborative dependency graph for deep learning theory. Proofs are machine-checked
            by the Lean 4 kernel with zero trust assumptions and funded via programmatic milestone escrows.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={() => setActiveTab('blueprint')}
              className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 text-xs font-medium tracking-wide transition-colors flex items-center gap-2 cursor-pointer"
            >
              <span>Explore Blueprint DAG</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setIsStandalonePlaygroundOpen(true)}
              className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-neutral-300 text-neutral-800 dark:text-neutral-200 text-xs font-mono transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Launch Lean 4 Kernel</span>
            </button>

            <button
              onClick={() => setActiveTab('bounties')}
              className="px-4 py-2.5 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white text-xs font-mono transition-colors cursor-pointer"
            >
              View Bounties ($14,500)
            </button>
          </div>
        </section>

        {/* Minimal Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 divide-x divide-y sm:divide-y-0 divide-neutral-200 dark:divide-neutral-800 font-mono text-xs">
          <div className="p-3.5">
            <span className="text-neutral-500 block text-[10px] uppercase tracking-wider">
              Formalized Nodes
            </span>
            <span className="text-base font-bold text-neutral-900 dark:text-white">
              13 Theorems
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-neutral-500 block text-[10px] uppercase tracking-wider">
              Kernel Verified
            </span>
            <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
              6 Verified (46%)
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-neutral-500 block text-[10px] uppercase tracking-wider">
              Active Escrow
            </span>
            <span className="text-base font-bold text-neutral-900 dark:text-white">
              $14,500 USD
            </span>
          </div>

          <div className="p-3.5">
            <span className="text-neutral-500 block text-[10px] uppercase tracking-wider">
              Cheating Axioms
            </span>
            <span className="text-base font-bold text-neutral-900 dark:text-white">
              0 Allowed
            </span>
          </div>
        </div>

        {/* Active Tab View */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                {activeTab === 'blueprint' && 'INTERACTIVE DEPENDENCY GRAPH'}
                {activeTab === 'bounties' && 'PROOF BOUNTY ESCROW BOARD'}
                {activeTab === 'spec' && 'FORMALIZATION PROTOCOL & SPECIFICATION'}
                {activeTab === 'playground' && 'LEAN 4 LIVE KERNEL RUNNER'}
              </span>
            </div>

            <span className="text-xs font-mono text-neutral-500">
              {activeTab === 'blueprint' && 'Click nodes to inspect LaTeX & Lean 4 declarations'}
              {activeTab === 'bounties' && 'Bounties disburse automatically on passing CI'}
              {activeTab === 'spec' && 'Patrick Massot blueprint pipeline & CI auditor'}
              {activeTab === 'playground' && 'Proof checking in sandbox'}
            </span>
          </div>

          {activeTab === 'blueprint' && <MathGraph />}
          {activeTab === 'bounties' && <BountyBoard />}
          {activeTab === 'spec' && <AxiomAuditorSpec />}
          {activeTab === 'playground' && (
            <div className="border border-neutral-200 dark:border-neutral-800 p-8 text-center bg-white dark:bg-neutral-900">
              <div className="max-w-md mx-auto space-y-4">
                <Code2 className="w-8 h-8 mx-auto text-neutral-400" />
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 font-mono">
                  Interactive Lean 4 Environment
                </h3>
                <p className="text-xs text-neutral-500">
                  Select any incomplete lemma in the Blueprint or open the full sandbox to test proof tactics against the compiler kernel.
                </p>
                <button
                  onClick={() => setIsStandalonePlaygroundOpen(true)}
                  className="px-4 py-2 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-xs font-mono hover:opacity-90 transition-opacity"
                >
                  Open Sandbox Runner
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Global Standalone Playground Modal */}
      <LeanPlayground
        initialTheorem={THEOREM_NODES[6]} // Spectral bias bounty target
        isOpen={isStandalonePlaygroundOpen}
        onClose={() => setIsStandalonePlaygroundOpen(false)}
      />

      {/* Minimal Swiss Footer */}
      <footer className="mt-auto border-t border-neutral-200 dark:border-neutral-800 py-6 text-xs font-mono text-neutral-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-neutral-900 dark:text-white">OpenTheory</span>
            <span>—</span>
            <span>Mathematical foundations for deep learning.</span>
          </div>

          <div className="flex items-center gap-6">
            <span>Lean 4.11.0</span>
            <span>Mathlib4</span>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              GitHub Repository
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

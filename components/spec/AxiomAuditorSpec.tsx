'use client';

import React from 'react';
import { ShieldCheck, Cpu, GitPullRequest, Layers, DollarSign } from 'lucide-react';

export default function AxiomAuditorSpec() {
  return (
    <div className="max-w-4xl mx-auto space-y-12 py-6 text-neutral-900 dark:text-neutral-100 font-sans">
      {/* Overview Block */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 pb-8">
        <div className="font-mono text-xs uppercase tracking-wider text-neutral-500 mb-2">
          Architecture & Verification Protocol
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50 mb-3">
          The OpenTheory Formalization Pipeline
        </h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-3xl">
          OpenTheory transforms speculative mathematical papers into an executable, machine-checked dependency DAG.
          By combining Patrick Massot’s <code>leanblueprint</code> specification with strict Lean 4 CI axiom checking and milestone escrows,
          the system removes human referee delays and guarantees mathematical truth with zero trust assumptions.
        </p>
      </div>

      {/* Grid: 4 Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            <Cpu className="w-4 h-4 text-emerald-500" />
            <span>1. Single Source of Truth: Lean 4</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            There is zero database for mathematical claims. The definitive source of truth is the public Git repository.
            The Next.js visualization DAG is generated directly from the Lean 4 compiler AST and Mathlib environment exports.
          </p>
        </div>

        <div className="p-5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>2. Strict Axiom Auditing</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            To prevent &ldquo;axiom cheating&rdquo; in bounty submissions (e.g. asserting <code>axiom cheat : False</code> to bypass hard proofs),
            every PR runs <code>scripts/audit_axioms.lean</code>. Only standard Mathlib axioms (<code>Classical.choice</code>, <code>Quot.sound</code>, <code>propext</code>) are permitted.
          </p>
        </div>

        <div className="p-5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            <span>3. Programmatic Milestone Escrows</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Grant funders and frontier AI labs fund research bounties tied to specific lemma leaves.
            Capital is never spent on unverified promises: smart contracts and escrow pools release funds automatically
            upon CI passing with <code>0 sorry</code>.
          </p>
        </div>

        <div className="p-5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            <GitPullRequest className="w-4 h-4 text-emerald-500" />
            <span>4. Polymath Crowdsourcing</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Modeled after Terence Tao&rsquo;s successful PFR formalization project, researchers do not need to understand
            the entire 100-page proof to contribute. They can claim isolated 5-line technical lemmas, verify them locally,
            and submit targeted PRs.
          </p>
        </div>
      </div>

      {/* Code Sample: The Axiom Auditor Script */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-wider text-neutral-500">
            Lean 4 Verification Script (scripts/audit_axioms.lean)
          </span>
          <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
            Enforced in GitHub Actions CI
          </span>
        </div>

        <pre className="p-4 bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-xs text-neutral-800 dark:text-neutral-200 overflow-x-auto leading-relaxed">
{`import Lean

open Lean

def standardAxioms : List Name := [
  \`Classical.choice,
  \`Quot.sound,
  \`propext
]

def main : IO UInt32 := do
  let env ← importModules [{ module := \`OpenTheory }] {}
  let mut violations : List (Name × Name) := []

  for (declName, _) in env.constants.toList do
    if declName.toString.startsWith "OpenTheory" then
      let (_, axioms) := (env.find? declName).get!.value.collectAxioms env
      for ax in axioms do
        if ¬ standardAxioms.contains ax then
          violations := (declName, ax) :: violations

  if ¬ violations.isEmpty then
    IO.println "[FATAL] Unauthorized axioms detected in proof submission:"
    for (decl, ax) in violations do
      IO.println s!"  Declaration: {decl} -> Illegal Axiom: {ax}"
    return 1

  IO.println "[VERIFIED] All declarations are sound against standard Mathlib axioms."
  return 0`}
        </pre>
      </div>

      {/* GitHub Action Workflow Configuration */}
      <div className="space-y-3">
        <span className="font-mono text-xs uppercase tracking-wider text-neutral-500">
          Continuous Integration Pipeline (.github/workflows/verify.yml)
        </span>
        <pre className="p-4 bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-xs text-neutral-800 dark:text-neutral-200 overflow-x-auto leading-relaxed">
{`name: Lean 4 Proof Verification
on: [pull_request, push]

jobs:
  verify-kernel:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Elan & Lean 4
        run: |
          curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh -s -- -y --default-toolchain none
          echo "$HOME/.elan/bin" >> $GITHUB_PATH
      - name: Build Proofs
        run: lake build
      - name: Audit Axioms (Reject Cheats)
        run: lake env lean --run scripts/audit_axioms.lean
      - name: Export Graph AST
        run: leanblueprint generate-json --output public/blueprint.json`}
        </pre>
      </div>
    </div>
  );
}

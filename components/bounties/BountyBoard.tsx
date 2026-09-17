'use client';

import React, { useState } from 'react';
import { THEOREM_NODES } from '@/lib/graph-data';
import { TheoremNode } from '@/lib/types';
import LeanPlayground from '../verifier/LeanPlayground';
import { ExternalLink, Code2, ShieldCheck, ArrowUpRight, Terminal } from 'lucide-react';

export default function BountyBoard() {
  const [activeTheoremForPlayground, setActiveTheoremForPlayground] = useState<TheoremNode | null>(null);
  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);

  const bountyNodes = THEOREM_NODES.filter((t) => !!t.bounty);
  const totalBountyUsd = bountyNodes.reduce((acc, t) => acc + (t.bounty?.amountUsd ?? 0), 0);

  const handleLaunchVerifier = (thm: TheoremNode) => {
    setActiveTheoremForPlayground(thm);
    setIsPlaygroundOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Escrow Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 divide-y md:divide-y-0 md:divide-x divide-neutral-200 dark:border-neutral-800 font-mono text-xs">
        <div className="p-4">
          <div className="text-neutral-500 uppercase tracking-wider text-[11px] mb-1">
            Total Active Escrow
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            ${totalBountyUsd.toLocaleString()}
          </div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1">
            Programmatic CI Disbursal
          </div>
        </div>

        <div className="p-4">
          <div className="text-neutral-500 uppercase tracking-wider text-[11px] mb-1">
            Open Proof Targets
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            {bountyNodes.length}
          </div>
          <div className="text-[10px] text-neutral-500 mt-1">
            4 Intermediate • 2 Informal • 1 Grand
          </div>
        </div>

        <div className="p-4">
          <div className="text-neutral-500 uppercase tracking-wider text-[11px] mb-1">
            Verification Engine
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            Lean 4.11
          </div>
          <div className="text-[10px] text-neutral-500 mt-1">
            Mathlib4 Pinned Toolchain
          </div>
        </div>

        <div className="p-4">
          <div className="text-neutral-500 uppercase tracking-wider text-[11px] mb-1">
            Axiom Security Filter
          </div>
          <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="w-5 h-5" />
            <span>0 Cheats</span>
          </div>
          <div className="text-[10px] text-neutral-500 mt-1">
            Strict #print axioms in CI
          </div>
        </div>
      </div>

      {/* Swiss Minimalist Table */}
      <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-x-auto">
        <table className="w-full text-left text-xs font-mono">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-500 uppercase tracking-wider text-[10px]">
              <th className="py-3 px-4">Code ID</th>
              <th className="py-3 px-4 font-sans">Theorem & Statement</th>
              <th className="py-3 px-4">Domain</th>
              <th className="py-3 px-4">Sponsor</th>
              <th className="py-3 px-4 text-right">Bounty (USD)</th>
              <th className="py-3 px-4 text-center">Formalize</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {bountyNodes.map((thm) => {
              const githubUrl = thm.githubPath
                ? `https://github.com/open-theory/open-theory/blob/main/${thm.githubPath}${
                    thm.githubLine ? `#L${thm.githubLine}` : ''
                  }`
                : `https://github.com/open-theory/open-theory`;

              return (
                <tr
                  key={thm.id}
                  className="hover:bg-neutral-50 dark:hover:bg-neutral-950/60 transition-colors"
                >
                  <td className="py-3.5 px-4 font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                    {thm.codeId}
                  </td>

                  <td className="py-3.5 px-4 max-w-md">
                    <div className="font-sans text-xs font-medium text-neutral-900 dark:text-neutral-100 mb-0.5">
                      {thm.title}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {thm.leanName}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                    {thm.area}
                  </td>

                  <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                    {thm.bounty?.sponsor}
                  </td>

                  <td className="py-3.5 px-4 text-right font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                    ${thm.bounty?.amountUsd.toLocaleString()}
                  </td>

                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => handleLaunchVerifier(thm)}
                        className="px-2.5 py-1 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 text-[11px] transition-opacity flex items-center gap-1 cursor-pointer"
                        title="Open interactive Lean 4 verification sandbox"
                      >
                        <Terminal className="w-3 h-3" />
                        <span>Verify</span>
                      </button>
                      <a
                        href="https://github.com/codespaces/new?hide_repo_select=true&ref=main"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 text-neutral-700 dark:text-neutral-300 text-[11px] transition-colors flex items-center gap-1"
                        title="Prove in browser VS Code (Lean 4 ready)"
                      >
                        <Code2 className="w-3 h-3" />
                        <span>Code</span>
                      </a>
                      <a
                        href={githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                        title="View formal Lean source on GitHub"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Verifier Modal */}
      <LeanPlayground
        initialTheorem={activeTheoremForPlayground}
        isOpen={isPlaygroundOpen}
        onClose={() => setIsPlaygroundOpen(false)}
      />
    </div>
  );
}

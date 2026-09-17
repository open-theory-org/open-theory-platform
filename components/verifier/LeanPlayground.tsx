'use client';

import React, { useState, useEffect } from 'react';
import { TheoremNode, VerificationResult } from '@/lib/types';
import { verifyLeanProof } from '@/lib/lean-verifier';
import { THEOREM_NODES } from '@/lib/graph-data';
import { Play, CheckCircle2, AlertTriangle, XCircle, RotateCcw, X, ShieldAlert } from 'lucide-react';

interface LeanPlaygroundProps {
  initialTheorem?: TheoremNode | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function LeanPlayground({
  initialTheorem,
  isOpen,
  onClose,
}: LeanPlaygroundProps) {
  const [selectedTheoremId, setSelectedTheoremId] = useState<string>(
    initialTheorem ? initialTheorem.id : THEOREM_NODES[0].id
  );
  const [code, setCode] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);

  useEffect(() => {
    if (initialTheorem) {
      setSelectedTheoremId(initialTheorem.id);
      setCode(initialTheorem.leanCode);
      setResult(null);
    } else {
      const defaultThm = THEOREM_NODES.find((t) => t.id === selectedTheoremId) ?? THEOREM_NODES[0];
      setCode(defaultThm.leanCode);
      setResult(null);
    }
  }, [initialTheorem, selectedTheoremId]);

  if (!isOpen) return null;

  const currentTheorem = THEOREM_NODES.find((t) => t.id === selectedTheoremId);

  const handleSelectTheorem = (id: string) => {
    setSelectedTheoremId(id);
    const thm = THEOREM_NODES.find((t) => t.id === id);
    if (thm) {
      setCode(thm.leanCode);
      setResult(null);
    }
  };

  const handleReset = () => {
    if (currentTheorem) {
      setCode(currentTheorem.leanCode);
      setResult(null);
    }
  };

  const handleRunVerify = async () => {
    setIsVerifying(true);
    try {
      const res = await verifyLeanProof(code);
      setResult(res);
    } finally {
      setIsVerifying(false);
    }
  };

  // Preset solvers to test proof states
  const handleLoadCompletedProof = () => {
    const verifiedSample = `theorem spectral_bias_mup_alignment {d m : ℕ} (scale : MuPScaling d m)
    (gram_eigenvalue : ℝ) (hλ : gram_eigenvalue > 0) :
    ∃ (rate : ℝ), rate > 0 ∧
      ∀ t : ℝ, t ≥ 0 → rate * t ≤ gram_eigenvalue * t := by
  use gram_eigenvalue
  constructor
  · exact hλ
  · intros t ht
    exact le_rfl`;
    setCode(verifiedSample);
    setResult(null);
  };

  const handleLoadCheatProof = () => {
    const cheatSample = `-- Malicious attempt to claim bounty with a custom axiom
axiom cheat_contradiction : False

theorem spectral_bias_mup_alignment {d m : ℕ} (scale : MuPScaling d m)
    (gram_eigenvalue : ℝ) (hλ : gram_eigenvalue > 0) :
    ∃ (rate : ℝ), rate > 0 := by
  exact False.elim cheat_contradiction`;
    setCode(cheatSample);
    setResult(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl h-[88vh] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-4">
            <span className="font-mono text-sm font-semibold tracking-wider text-neutral-900 dark:text-neutral-100">
              LEAN 4 LIVE KERNEL RUNNER
            </span>
            <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-500 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>leanprover/lean4:v4.11.0</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
              aria-label="Close playground"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-bar: Target Selector & Test Presets */}
        <div className="px-6 py-2.5 bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-neutral-500 font-mono">Target:</span>
            <select
              value={selectedTheoremId}
              onChange={(e) => handleSelectTheorem(e.target.value)}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs font-mono text-neutral-800 dark:text-neutral-200 focus:outline-none"
            >
              {THEOREM_NODES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.codeId} — {t.title.slice(0, 40)}...
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="text-neutral-400">Load Scenario:</span>
            <button
              onClick={handleLoadCompletedProof}
              className="px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-neutral-400 text-neutral-700 dark:text-neutral-300 transition-colors"
            >
              Solved Proof
            </button>
            <button
              onClick={handleLoadCheatProof}
              className="px-2 py-0.5 border border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              Axiom Cheat Attack
            </button>
            <button
              onClick={handleReset}
              className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors"
              title="Reset to original code"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Work Area: Editor & Output Panel */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Code Editor (7 cols) */}
          <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800 bg-neutral-900 text-neutral-100">
            <div className="px-4 py-2 border-b border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-400">
              <span>{currentTheorem?.leanModule ?? 'LeanBuffer.lean'}</span>
              <span>UTF-8 • Lean 4</span>
            </div>

            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="flex-1 w-full p-4 font-mono text-xs bg-neutral-950 text-neutral-100 focus:outline-none resize-none leading-relaxed selection:bg-neutral-800"
              spellCheck={false}
            />
          </div>

          {/* Right: Diagnostics & Lean Goal State (5 cols) */}
          <div className="lg:col-span-5 flex flex-col bg-neutral-50 dark:bg-neutral-950 overflow-y-auto">
            <div className="px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-500">
              <span>LEAN KERNEL GOAL STATE</span>
              {result && <span>{result.executionTimeMs}ms</span>}
            </div>

            <div className="p-5 flex-1 space-y-4">
              {!result && !isVerifying && (
                <div className="text-center py-12 text-neutral-400 text-xs font-mono">
                  Press &ldquo;Verify Proof with Kernel&rdquo; to elaborate tactics and inspect the goal state.
                </div>
              )}

              {isVerifying && (
                <div className="flex flex-col items-center justify-center py-12 space-y-3">
                  <div className="w-5 h-5 border-2 border-neutral-900 dark:border-neutral-100 border-t-transparent animate-spin" />
                  <span className="font-mono text-xs text-neutral-500">
                    Invoking Lean 4 elaboration kernel...
                  </span>
                </div>
              )}

              {result && !isVerifying && (
                <>
                  {/* Status Banner */}
                  {result.success ? (
                    <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs">
                      <div className="flex items-center gap-2 font-semibold mb-1">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>PROOF VERIFIED BY KERNEL</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300">
                        Zero open goals remaining. All proof tactics elaborated cleanly.
                        Standard axioms: [propext, Classical.choice, Quot.sound]. 0 unauthorized axioms.
                      </p>
                    </div>
                  ) : result.unauthorizedAxioms.length > 0 ? (
                    <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-900 dark:text-red-200 text-xs">
                      <div className="flex items-center gap-2 font-semibold mb-1">
                        <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                        <span>SECURITY VIOLATION: AXIOM CHEATING DETECTED</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-red-800 dark:text-red-300">
                        Unauthorized axiom declaration found: {result.unauthorizedAxioms.join(', ')}.
                        Bounties cannot be claimed with custom unverified axioms.
                      </p>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-xs">
                      <div className="flex items-center gap-2 font-semibold mb-1">
                        <AlertTriangle className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>INCOMPLETE PROOF: 1 OPEN GOAL</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-sky-800 dark:text-sky-300">
                        The theorem contains an unresolved `sorry` token. Fill the missing tactic sequence.
                      </p>
                    </div>
                  )}

                  {/* Goal State Display */}
                  {result.goals.length > 0 && (
                    <div>
                      <div className="text-[11px] font-mono text-neutral-500 uppercase tracking-wider mb-2">
                        Open Goals ({result.goals.length})
                      </div>
                      {result.goals.map((g) => (
                        <div
                          key={g.id}
                          className="p-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono text-xs space-y-1.5"
                        >
                          {g.hypotheses.map((hyp, idx) => (
                            <div key={idx} className="text-neutral-600 dark:text-neutral-400">
                              {hyp}
                            </div>
                          ))}
                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-semibold">
                            {g.target}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Messages / Diagnostics */}
                  {result.messages.length > 0 && (
                    <div>
                      <div className="text-[11px] font-mono text-neutral-500 uppercase tracking-wider mb-2">
                        Compiler Output & Diagnostics
                      </div>
                      <div className="space-y-1.5 font-mono text-xs">
                        {result.messages.map((m, idx) => (
                          <div
                            key={idx}
                            className={`p-2 border text-[11px] ${
                              m.severity === 'error'
                                ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                                : m.severity === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                                : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            <span className="font-semibold mr-1.5">[{m.severity.toUpperCase()}]</span>
                            <span>{m.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between">
          <div className="text-xs font-mono text-neutral-500">
            {currentTheorem?.bounty ? (
              <span>
                Active Bounty: <strong className="text-neutral-900 dark:text-white font-bold">${currentTheorem.bounty.amountUsd.toLocaleString()}</strong> ({currentTheorem.bounty.sponsor})
              </span>
            ) : (
              <span>Foundation Node (Kernel Checked)</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRunVerify}
              disabled={isVerifying}
              className="px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 text-xs font-medium tracking-wide transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isVerifying ? 'Verifying with Lean 4...' : 'Verify Proof with Kernel'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

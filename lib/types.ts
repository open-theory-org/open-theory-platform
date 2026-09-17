export type ProofStatus = 
  | 'conjecture'       // 🔴 Open Grand Conjecture
  | 'informal'         // 🟡 Stated in LaTeX, unformalized
  | 'has_sorry'        // 🔵 Formalized in Lean 4 with sorry tags
  | 'kernel_verified'; // 🟢 Fully verified by Lean 4 kernel, 0 sorry, 0 custom axioms

export type ComplexityLevel = 'Elementary' | 'Intermediate' | 'Deep Frontier';

export interface AcademicCitation {
  authors: string;
  year: number;
  title: string;
  venue?: string; // e.g. "NeurIPS 2021", "arXiv preprint"
  arxivId?: string; // e.g. "2011.14522"
  arxivUrl?: string; // e.g. "https://arxiv.org/abs/2011.14522"
  theoremReference?: string; // e.g. "Theorem 4.2, p. 18"
  bibtex?: string;
}

export interface BountyInfo {
  amountUsd: number;
  sponsor: string;
  sponsorLogoText?: string;
  escrowAddress: string;
  status: 'funded' | 'in_review' | 'claimed';
  claimedBy?: string;
  prUrl?: string;
}

export interface TheoremNode {
  id: string;
  codeId: string; // e.g. "CONJ-01", "THM-2.1", "LEM-3.4", "DEF-01"
  title: string;
  area: 'Representation Dynamics' | 'Generalization Theory' | 'Kernel Regimes' | 'Spectral Geometry';
  status: ProofStatus;
  complexity: ComplexityLevel;
  authors: string[];
  informalLatex: string;
  informalDescription: string;
  proofSketch?: string; // Human mathematical intuition
  citation?: AcademicCitation;
  leanCode: string;
  leanName: string;
  leanModule: string;
  githubPath?: string;
  githubLine?: number;
  axiomsUsed: string[];
  dependencies: string[]; // parent node IDs (prerequisites)
  bounty?: BountyInfo;
}

export interface VerificationGoal {
  id: number;
  hypotheses: string[];
  target: string;
}

export interface VerificationResult {
  success: boolean;
  hasSorry: boolean;
  unauthorizedAxioms: string[];
  goals: VerificationGoal[];
  messages: Array<{
    line: number;
    column: number;
    severity: 'error' | 'warning' | 'info';
    text: string;
  }>;
  executionTimeMs: number;
  kernelCommit: string;
}

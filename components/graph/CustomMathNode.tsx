'use client';

import React, { memo } from 'react';
import { Handle, Position, NodeProps, Node } from '@xyflow/react';
import { TheoremNode, ProofStatus } from '@/lib/types';
import LatexRenderer from '../math/LatexRenderer';

export type MathNodeType = Node<{ theorem: TheoremNode }, 'mathNode'>;

const STATUS_CONFIG: Record<
  ProofStatus,
  { label: string; dotClass: string; borderClass: string }
> = {
  conjecture: {
    label: 'Conjecture',
    dotClass: 'bg-red-500',
    borderClass: 'border-l-4 border-l-red-500',
  },
  informal: {
    label: 'Informal',
    dotClass: 'bg-amber-500',
    borderClass: 'border-l-4 border-l-amber-500',
  },
  has_sorry: {
    label: 'Has sorry',
    dotClass: 'bg-sky-500',
    borderClass: 'border-l-4 border-l-sky-500',
  },
  kernel_verified: {
    label: 'Verified',
    dotClass: 'bg-emerald-500',
    borderClass: 'border-l-4 border-l-emerald-500',
  },
};

function CustomMathNodeComponent({ data, selected }: NodeProps<MathNodeType>) {
  const theorem = data.theorem;
  const config = STATUS_CONFIG[theorem.status];

  return (
    <div
      className={`group relative w-72 bg-white dark:bg-neutral-900 border ${
        selected ? 'border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white' : 'border-neutral-200 dark:border-neutral-800'
      } ${config.borderClass} p-3.5 text-left transition-all duration-100 hover:border-neutral-400 dark:hover:border-neutral-600`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2 !h-2 !bg-neutral-400 dark:!bg-neutral-600 !border-0 !rounded-none"
      />

      {/* Header: Code & Status */}
      <div className="flex items-center justify-between text-[11px] font-mono mb-2">
        <span className="font-semibold text-neutral-900 dark:text-neutral-100 tracking-wider">
          {theorem.codeId}
        </span>
        <div className="flex items-center gap-2">
          {theorem.bounty && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700">
              ${theorem.bounty.amountUsd.toLocaleString()}
            </span>
          )}
          <span className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
            <span className={`inline-block w-1.5 h-1.5 rounded-full ${config.dotClass}`} />
            <span className="uppercase text-[9px] tracking-widest">{config.label}</span>
          </span>
        </div>
      </div>

      {/* Title */}
      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 line-clamp-2 leading-snug mb-2">
        {theorem.title}
      </div>

      {/* KaTeX formula preview */}
      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono py-1 border-t border-neutral-100 dark:border-neutral-800 overflow-hidden text-ellipsis whitespace-nowrap">
        <LatexRenderer latex={theorem.informalLatex} />
      </div>

      {/* Lean declaration preview */}
      <div className="mt-1 text-[10px] font-mono text-neutral-400 dark:text-neutral-500 truncate">
        {theorem.leanName}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2 !h-2 !bg-neutral-400 dark:!bg-neutral-600 !border-0 !rounded-none"
      />
    </div>
  );
}

export const CustomMathNode = memo(CustomMathNodeComponent);

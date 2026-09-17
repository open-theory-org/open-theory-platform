'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
  NodeMouseHandler,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { CustomMathNode } from './CustomMathNode';
import { getInitialGraphElements } from '@/lib/layout-dag';
import { TheoremNode, ProofStatus } from '@/lib/types';
import NodeInspector from './NodeInspector';
import LeanPlayground from '../verifier/LeanPlayground';
import { Search, Filter, Maximize2, ShieldCheck, DollarSign } from 'lucide-react';

import type { NodeTypes } from '@xyflow/react';

const nodeTypes: NodeTypes = {
  mathNode: CustomMathNode,
};

function InnerMathGraph() {
  const { nodes: initialNodes, edges: initialEdges } = useMemo(() => getInitialGraphElements(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const [selectedTheorem, setSelectedTheorem] = useState<TheoremNode | null>(null);
  const [playgroundTheorem, setPlaygroundTheorem] = useState<TheoremNode | null>(null);
  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { fitView, setCenter } = useReactFlow();

  // Filter and highlight nodes based on criteria
  const filteredNodes = useMemo(() => {
    return nodes.map((node) => {
      const thm = node.data.theorem;
      const matchesSearch =
        searchQuery === '' ||
        thm.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        thm.codeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        thm.leanName.toLowerCase().includes(searchQuery.toLowerCase());

      let matchesFilter = true;
      if (statusFilter === 'bounties') {
        matchesFilter = !!thm.bounty;
      } else if (statusFilter !== 'all') {
        matchesFilter = thm.status === statusFilter;
      }

      const isVisible = matchesSearch && matchesFilter;
      const isSelected = selectedTheorem?.id === thm.id;

      return {
        ...node,
        hidden: !isVisible,
        selected: isSelected,
      };
    });
  }, [nodes, searchQuery, statusFilter, selectedTheorem]);

  const onNodeClick: NodeMouseHandler = useCallback((_, node) => {
    const thm = (node.data as { theorem: TheoremNode }).theorem;
    setSelectedTheorem(thm);
  }, []);

  const handleSelectNodeById = useCallback(
    (nodeId: string) => {
      const targetNode = nodes.find((n) => n.id === nodeId);
      if (targetNode) {
        setSelectedTheorem(targetNode.data.theorem);
        setCenter(targetNode.position.x + 150, targetNode.position.y + 75, {
          duration: 600,
          zoom: 1,
        });
      }
    },
    [nodes, setCenter]
  );

  const handleOpenPlayground = (theorem: TheoremNode) => {
    setPlaygroundTheorem(theorem);
    setIsPlaygroundOpen(true);
  };

  return (
    <div className="relative w-full h-[720px] lg:h-[800px] border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
      {/* Top Filter and Search Strip */}
      <div className="absolute top-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        {/* Search */}
        <div className="pointer-events-auto flex items-center bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 shadow-xs w-72">
          <Search className="w-3.5 h-3.5 text-neutral-400 mr-2 shrink-0" />
          <input
            type="text"
            placeholder="Search theorem, code ID, or symbol..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs font-mono bg-transparent text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none"
          />
        </div>

        {/* Filter Pills */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-1 shadow-xs text-xs font-mono">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-2.5 py-1 transition-colors ${
              statusFilter === 'all'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            All (13)
          </button>
          <button
            onClick={() => setStatusFilter('kernel_verified')}
            className={`px-2.5 py-1 flex items-center gap-1.5 transition-colors ${
              statusFilter === 'kernel_verified'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Verified (6)
          </button>
          <button
            onClick={() => setStatusFilter('has_sorry')}
            className={`px-2.5 py-1 flex items-center gap-1.5 transition-colors ${
              statusFilter === 'has_sorry'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Incomplete (4)
          </button>
          <button
            onClick={() => setStatusFilter('informal')}
            className={`px-2.5 py-1 flex items-center gap-1.5 transition-colors ${
              statusFilter === 'informal'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Informal (2)
          </button>
          <button
            onClick={() => setStatusFilter('conjecture')}
            className={`px-2.5 py-1 flex items-center gap-1.5 transition-colors ${
              statusFilter === 'conjecture'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Conjecture (1)
          </button>
          <button
            onClick={() => setStatusFilter('bounties')}
            className={`px-2.5 py-1 flex items-center gap-1.5 transition-colors border-l border-neutral-200 dark:border-neutral-800 ${
              statusFilter === 'bounties'
                ? 'bg-emerald-600 text-white'
                : 'text-emerald-600 dark:text-emerald-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            <DollarSign className="w-3 h-3" />
            <span>Bounties ($14.5k)</span>
          </button>
        </div>

        {/* Fit View Reset */}
        <div className="pointer-events-auto">
          <button
            onClick={() => fitView({ duration: 500, padding: 0.2 })}
            className="p-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors"
            title="Fit graph to viewport"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main React Flow Canvas */}
      <ReactFlow
        nodes={filteredNodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.2}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#71717a" gap={24} size={1} />
        <Controls
          showInteractive={false}
          className="!border !border-neutral-200 dark:!border-neutral-800 !bg-white dark:!bg-neutral-900 !shadow-none !rounded-none"
        />
      </ReactFlow>

      {/* Slide-over Node Inspector */}
      <NodeInspector
        theorem={selectedTheorem}
        onClose={() => setSelectedTheorem(null)}
        onSelectNodeId={handleSelectNodeById}
        onOpenPlayground={handleOpenPlayground}
      />

      {/* In-Browser Lean Verifier Playground Modal */}
      <LeanPlayground
        initialTheorem={playgroundTheorem}
        isOpen={isPlaygroundOpen}
        onClose={() => setIsPlaygroundOpen(false)}
      />
    </div>
  );
}

export default function MathGraph() {
  return (
    <ReactFlowProvider>
      <InnerMathGraph />
    </ReactFlowProvider>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';

interface HeaderProps {
  activeTab: 'blueprint' | 'bounties' | 'spec' | 'playground';
  setActiveTab: (tab: 'blueprint' | 'bounties' | 'spec' | 'playground') => void;
}

export default function Header({ activeTab, setActiveTab }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-neutral-950/95 backdrop-blur-xs border-b border-neutral-200 dark:border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        {/* Left: Brand Monogram & Name */}
        <div className="flex items-center gap-6">
          <Link
            href="/"
            onClick={() => setActiveTab('blueprint')}
            className="flex items-center gap-2 group"
          >
            <span className="font-mono text-sm font-black px-1.5 py-0.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 tracking-tighter">
              OT
            </span>
            <span className="font-sans text-sm font-semibold tracking-tight text-neutral-900 dark:text-white">
              OpenTheory
            </span>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1 text-xs font-mono">
            <button
              onClick={() => setActiveTab('blueprint')}
              className={`px-3 py-1.5 transition-colors ${
                activeTab === 'blueprint'
                  ? 'text-neutral-900 dark:text-white font-semibold border-b-2 border-neutral-900 dark:border-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Blueprint (DAG)
            </button>
            <button
              onClick={() => setActiveTab('bounties')}
              className={`px-3 py-1.5 transition-colors ${
                activeTab === 'bounties'
                  ? 'text-neutral-900 dark:text-white font-semibold border-b-2 border-neutral-900 dark:border-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Bounties ($14,500)
            </button>
            <button
              onClick={() => setActiveTab('playground')}
              className={`px-3 py-1.5 transition-colors ${
                activeTab === 'playground'
                  ? 'text-neutral-900 dark:text-white font-semibold border-b-2 border-neutral-900 dark:border-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Lean 4 Kernel
            </button>
            <button
              onClick={() => setActiveTab('spec')}
              className={`px-3 py-1.5 transition-colors ${
                activeTab === 'spec'
                  ? 'text-neutral-900 dark:text-white font-semibold border-b-2 border-neutral-900 dark:border-white'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Axiom Auditor & Architecture
            </button>
          </nav>
        </div>

        {/* Right: Kernel status & GitHub */}
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px] text-neutral-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kernel: Lean 4.11 Online</span>
          </div>

          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
            title="GitHub Repository"
          >
            <svg
              className="w-4 h-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}

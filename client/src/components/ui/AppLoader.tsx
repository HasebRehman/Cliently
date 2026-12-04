import React from 'react';
import { BrandLogo } from './BrandLogo.js';

export const AppLoader: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Loading your workspace"
    className="fixed inset-0 flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#070F2B] p-6">
    <div aria-hidden="true" className="pointer-events-none absolute h-80 w-80 rounded-full bg-[#535C91]/15 blur-3xl" />
    <div className="relative flex flex-col items-center text-center">
      <div className="relative mb-7 flex h-28 w-28 items-center justify-center">
        <div aria-hidden="true" className="absolute inset-0 rounded-full border border-[#9290C3]/15" />
        <div aria-hidden="true" className="cliently-loader-orbit absolute inset-0 rounded-full border-2 border-transparent border-t-[#9290C3] border-r-[#535C91]/40" />
        <BrandLogo className="h-16 w-16 drop-shadow-lg" />
      </div>
      <div aria-hidden="true" className="text-3xl font-extrabold leading-none tracking-[-0.04em] text-white font-heading">Cliently<span className="text-[#9290C3]">.</span></div>
      <p className="mt-3 text-sm text-indigo-200/65">Getting your workspace ready</p>
      <div aria-hidden="true" className="mt-6 flex gap-1.5">
        {[0, 1, 2].map((dot) => <span key={dot} className="cliently-loader-dot h-1.5 w-1.5 rounded-full bg-[#9290C3]" style={{ animationDelay: `${dot * 160}ms` }} />)}
      </div>
    </div>
  </div>
);

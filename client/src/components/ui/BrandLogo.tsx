import React from 'react';
import { cn } from '../../lib/utils.js';

/** Shared Cliently brand mark: client and team conversations. */
export const BrandLogo: React.FC<{ className?: string }> = ({ className }) => (
  <img
    src="/cliently-logo.svg?v=3"
    alt="Cliently"
    width={64}
    height={64}
    draggable={false}
    className={cn('inline-block shrink-0 object-contain', className)}
  />
);

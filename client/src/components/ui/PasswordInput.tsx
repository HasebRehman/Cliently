import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, InputProps } from './Input.js';

export const PasswordInput = React.forwardRef<HTMLInputElement, Omit<InputProps, 'type' | 'rightAddon'>>(
  ({ label, disabled, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;
    return <Input
      {...props}
      ref={ref}
      label={label}
      disabled={disabled}
      type={visible ? 'text' : 'password'}
      rightAddon={
        <button
          type="button"
          disabled={disabled}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label?.toLowerCase() || 'password'}`}
          aria-pressed={visible}
          onMouseDown={event => event.preventDefault()}
          onClick={() => setVisible(value => !value)}
          className="pointer-events-auto p-1 rounded-md text-slate-400 hover:text-[#535C91] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9290C3] disabled:opacity-50 transition-colors"
        >
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      }
    />;
  }
);
PasswordInput.displayName = 'PasswordInput';

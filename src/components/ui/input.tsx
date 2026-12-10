// SPDX-License-Identifier: MIT

import * as React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: 'regular' | 'small';
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', controlSize = 'regular', ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          'w-full bg-white text-[rgba(0,0,0,0.85)] placeholder:text-[rgba(0,0,0,0.28)] border border-[rgba(0,0,0,0.22)] border-t-[rgba(0,0,0,0.32)] shadow-[inset_0_1px_1px_rgba(0,0,0,0.05)] rounded-[2px] focus-visible:outline-none focus-visible:border-[#4C98FF] focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] disabled:opacity-50 disabled:bg-[#F3F3F3] tabular-nums',
          controlSize === 'regular'
            ? 'h-[22px] px-1.5 text-[13px] leading-[18px]'
            : 'h-[19px] px-1.5 text-[11px] leading-[14px]',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  controlSize?: 'regular' | 'small';
  onClear?: () => void;
  containerClassName?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, containerClassName, controlSize = 'small', value, onClear, ...props }, ref) => {
    const hasValue = typeof value === 'string' && value.length > 0;
    return (
      <div className={cn('relative flex items-center', containerClassName)}>
        <Search
          aria-hidden="true"
          className="w-3 h-3 text-[rgba(0,0,0,0.45)] absolute left-2 pointer-events-none"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          className={cn(
            'w-full bg-white text-[rgba(0,0,0,0.85)] placeholder:text-[rgba(0,0,0,0.34)] border border-[rgba(0,0,0,0.20)] border-t-[rgba(0,0,0,0.28)] shadow-[inset_0_1px_1px_rgba(0,0,0,0.04)] rounded-[4px] focus-visible:outline-none focus-visible:border-[#4C98FF] focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] [&::-webkit-search-cancel-button]:appearance-none',
            controlSize === 'regular'
              ? 'h-[22px] pl-6 pr-6 text-[12px] leading-[18px]'
              : 'h-[19px] pl-6 pr-5 text-[11px] leading-[14px]',
            className,
          )}
          {...props}
        />
        {hasValue && onClear && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={onClear}
            className="absolute right-1.5 w-3.5 h-3.5 rounded-full bg-[rgba(0,0,0,0.24)] hover:bg-[rgba(0,0,0,0.38)] text-white inline-flex items-center justify-center cursor-default"
          >
            <X className="w-2.5 h-2.5" strokeWidth={2.5} />
          </button>
        )}
      </div>
    );
  },
);
SearchInput.displayName = 'SearchInput';

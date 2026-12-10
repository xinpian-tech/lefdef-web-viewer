// SPDX-License-Identifier: MIT

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center justify-center shrink-0 rounded-full font-semibold tabular-nums select-none whitespace-nowrap',
  {
    variants: {
      variant: {
        sidebar: 'min-w-[18px] h-[16px] px-1.5 text-[11px] leading-[16px] bg-black/15 text-[rgba(0,0,0,0.58)]',
        neutral: 'px-1.5 h-[16px] text-[10px] leading-[16px] bg-black/8 text-[rgba(0,0,0,0.68)] border border-black/10 rounded-[3px]',
        accent: 'px-1.5 h-[16px] text-[10px] leading-[16px] bg-[#0A64FF]/12 text-[#0050D6] border border-[#0A64FF]/25 rounded-[3px]',
        destructive: 'px-1.5 h-[16px] text-[10px] leading-[16px] bg-[#D93025] text-white',
        warning: 'px-1.5 h-[16px] text-[10px] leading-[16px] bg-[#E3A008]/20 text-[#8F5F00] border border-[#E3A008]/35 rounded-[3px]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge: React.FC<BadgeProps> = ({ className, variant, ...props }) => (
  <span className={cn(badgeVariants({ variant, className }))} {...props} />
);

// SPDX-License-Identifier: MIT

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap font-[var(--hig-font-sans)] select-none transition-[filter,box-shadow,background] duration-[var(--hig-duration-fast)] ease-[var(--hig-ease-standard)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] disabled:opacity-45 disabled:pointer-events-none cursor-default',
  {
    variants: {
      variant: {
        // Aqua primary default action button (HIG p. 156, 179) — body/sheet/dialog only
        default:
          'text-white font-medium border border-[#005CE6] rounded-[4px] bg-[linear-gradient(180deg,#4CA2FF_0%,#006BFF_100%)] shadow-[0_1px_0_rgba(0,0,0,0.08)] active:bg-[linear-gradient(180deg,#328CF0_0%,#0058D6_100%)]',
        // Standard white body push button (HIG p. 179) — text-only
        secondary:
          'text-[rgba(0,0,0,0.85)] font-normal border border-[rgba(0,0,0,0.18)] border-b-[rgba(0,0,0,0.26)] rounded-[4px] bg-white shadow-[0_1px_0_rgba(0,0,0,0.05)] hover:bg-[#FAFAFA] active:bg-[#ECECEC]',
        // Subtle inline window-body action
        ghost:
          'text-[rgba(0,0,0,0.82)] font-normal rounded-[4px] bg-transparent border border-transparent hover:bg-black/5 active:bg-black/10',
        // Destructive body push button (text-only crisp white/rose border per HIG p. 179; placed >=24px left of safe buttons)
        destructive:
          'text-[#B91C1C] font-normal border border-[rgba(185,28,28,0.34)] border-b-[rgba(185,28,28,0.45)] rounded-[4px] bg-white shadow-[0_1px_0_rgba(0,0,0,0.05)] hover:bg-[#FEF2F2] active:bg-[#FEE2E2]',
        // Window-frame NSTexturedRoundedBezelStyle toolbar button (Table 36-1, HIG p. 177)
        toolbar:
          'text-[rgba(0,0,0,0.82)] font-normal border border-[rgba(0,0,0,0.18)] rounded-[4px] bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] shadow-[0_1px_0_rgba(255,255,255,0.55)] hover:brightness-[0.98] active:bg-[#E4E4E4] data-[active=true]:bg-[linear-gradient(180deg,#7B7B7B_0%,#636363_100%)] data-[active=true]:text-white data-[active=true]:border-[rgba(0,0,0,0.38)] data-[active=true]:shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]',
        // List-footer NSSmallSquareBezelStyle gradient button (HIG p. 184)
        gradient:
          'text-[#4A4A4A] font-normal border-r border-[#D4D4D4] last:border-r-0 bg-[linear-gradient(180deg,#FFFFFF_0%,#EFEFEF_100%)] hover:bg-[#F5F5F5] active:bg-[#DCDCDC] rounded-none',
        // Scope Bar NSRecessedBezelStyle filter button (HIG pp. 131, 187)
        scope:
          'rounded-full font-medium text-[#3A3A3A] bg-transparent border border-transparent hover:bg-black/5 data-[active=true]:bg-[#8E8E8E] data-[active=true]:text-white',
        // Fixed 21x21 circular Help (?) button (HIG p. 188)
        help:
          'rounded-full bg-white text-[#333333] font-medium border border-[rgba(0,0,0,0.20)] shadow-[0_1px_0_rgba(0,0,0,0.05)] hover:bg-[#FAFAFA] active:bg-[#E6E6E6]',
      },
      size: {
        regular: 'h-[21px] min-w-[68px] px-3 text-[13px] leading-[19px]',
        small: 'h-[18px] min-w-[46px] px-[9px] text-[11px] leading-[14px]',
        mini: 'h-[15px] min-w-[36px] px-[7px] text-[10px] leading-[12px]',
        toolbar: 'h-[22px] px-[9px] text-[12px] leading-[20px] gap-1.5',
        'toolbar-icon': 'h-[22px] min-w-[28px] px-1.5 text-[12px] leading-[20px] gap-1',
        gradient: 'h-[21px] min-w-[24px] px-1.5 text-[12px] leading-[20px]',
        scope: 'h-[18px] px-2 text-[11px] leading-[16px]',
        help: 'w-[21px] h-[21px] min-w-[21px] p-0 text-[13px] leading-[19px]',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'regular',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };

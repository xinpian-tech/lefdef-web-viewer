// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  controlSize?: 'regular' | 'small';
}

export const Checkbox = React.forwardRef<
  React.ComponentRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, controlSize = 'regular', checked, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    checked={checked}
    className={cn(
      'peer shrink-0 rounded-[3px] border border-[rgba(0,0,0,0.24)] bg-white shadow-[inset_0_1px_1px_rgba(0,0,0,0.05)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] disabled:opacity-45 data-[state=checked]:border-[#166CE0] data-[state=checked]:bg-[linear-gradient(180deg,#4CA2FF_0%,#1D7CF2_100%)] data-[state=indeterminate]:border-[#166CE0] data-[state=indeterminate]:bg-[linear-gradient(180deg,#4CA2FF_0%,#1D7CF2_100%)] text-white inline-flex items-center justify-center cursor-default',
      controlSize === 'regular' ? 'h-[14px] w-[14px]' : 'h-[12px] w-[12px]',
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      {checked === 'indeterminate' ? (
        <Minus className={controlSize === 'regular' ? 'h-2.5 w-2.5' : 'h-2 w-2'} strokeWidth={3} />
      ) : (
        <Check className={controlSize === 'regular' ? 'h-3 w-3' : 'h-2.5 w-2.5'} strokeWidth={3} />
      )}
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { cn } from '@/lib/utils';

export const RadioGroup = React.forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>
>(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Root
    ref={ref}
    className={cn('flex items-center gap-3', className)}
    {...props}
  />
));
RadioGroup.displayName = RadioGroupPrimitive.Root.displayName;

export interface RadioGroupItemProps
  extends React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item> {
  controlSize?: 'regular' | 'small';
}

export const RadioGroupItem = React.forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Item>,
  RadioGroupItemProps
>(({ className, controlSize = 'regular', ...props }, ref) => (
  <RadioGroupPrimitive.Item
    ref={ref}
    className={cn(
      'aspect-square shrink-0 rounded-full border border-[rgba(0,0,0,0.24)] bg-white shadow-[inset_0_1px_1px_rgba(0,0,0,0.05)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] disabled:opacity-45 data-[state=checked]:border-[#166CE0] data-[state=checked]:bg-[linear-gradient(180deg,#4CA2FF_0%,#1D7CF2_100%)] inline-flex items-center justify-center cursor-default',
      controlSize === 'regular' ? 'h-[14px] w-[14px]' : 'h-[12px] w-[12px]',
      className,
    )}
    {...props}
  >
    <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
      <span
        className={cn(
          'rounded-full bg-white shadow-[0_0.5px_1px_rgba(0,0,0,0.25)]',
          controlSize === 'regular' ? 'h-[5px] w-[5px]' : 'h-[4px] w-[4px]',
        )}
      />
    </RadioGroupPrimitive.Indicator>
  </RadioGroupPrimitive.Item>
));
RadioGroupItem.displayName = RadioGroupPrimitive.Item.displayName;

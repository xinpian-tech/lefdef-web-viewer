// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

export interface SelectTriggerProps
  extends React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> {
  controlSize?: 'regular' | 'small';
}

/**
 * OS X Yosemite Pop-Up Menu Button (HIG pp. 190-191):
 * 21px Regular / 18px Small, 4px radius, white face + Aqua blue right end-cap
 * bearing double up/down chevrons.
 */
const SelectTrigger = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Trigger>,
  SelectTriggerProps
>(({ className, children, controlSize = 'regular', ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex items-center justify-between gap-2 bg-white text-[rgba(0,0,0,0.85)] border border-[rgba(0,0,0,0.20)] border-b-[rgba(0,0,0,0.26)] rounded-[4px] shadow-[0_1px_0_rgba(0,0,0,0.04)] overflow-hidden pl-2 pr-0 focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] disabled:opacity-45 cursor-default',
      controlSize === 'regular'
        ? 'h-[21px] text-[13px] leading-[19px]'
        : 'h-[18px] text-[11px] leading-[16px]',
      className,
    )}
    {...props}
  >
    <span className="truncate text-left">{children}</span>
    <SelectPrimitive.Icon asChild>
      <span
        aria-hidden="true"
        className={cn(
          'shrink-0 h-full inline-flex items-center justify-center bg-[linear-gradient(180deg,#4CA2FF_0%,#006BFF_100%)] text-white border-l border-[#005CE6]',
          controlSize === 'regular' ? 'w-[17px]' : 'w-[15px]',
        )}
      >
        <ChevronsUpDown className="w-2.5 h-2.5" strokeWidth={2.5} />
      </span>
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectContent = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'popper', ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      sideOffset={2}
      className={cn(
        'osx-frosted-surface z-[90] min-w-[8rem] max-h-72 overflow-hidden rounded-[5px] py-1 text-[13px] text-[rgba(0,0,0,0.85)]',
        position === 'popper' && 'min-w-[var(--radix-select-trigger-width)]',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.Viewport className="p-0">{children}</SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectItem = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex h-[22px] w-full items-center pl-6 pr-3 text-[13px] leading-[22px] select-none outline-none cursor-default text-[rgba(0,0,0,0.85)] data-[highlighted]:bg-[#0A64FF] data-[highlighted]:text-white data-[disabled]:opacity-40 data-[disabled]:pointer-events-none',
      className,
    )}
    {...props}
  >
    <span className="absolute left-1.5 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-3 w-3" strokeWidth={2.75} />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

const SelectSeparator = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn('my-1 h-px bg-[rgba(0,0,0,0.10)]', className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectItem, SelectSeparator };

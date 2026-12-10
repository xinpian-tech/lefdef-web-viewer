// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;

/**
 * OS X Yosemite Popover (HIG p. 217):
 * Vibrant translucent panel anchored by a crisp triangular pointer arrow.
 */
const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = 'center', sideOffset = 6, children, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        'osx-frosted-surface z-[85] w-64 rounded-[6px] p-3 text-[11px] text-[rgba(0,0,0,0.85)] outline-none',
        className,
      )}
      {...props}
    >
      <PopoverPrimitive.Arrow
        width={12}
        height={6}
        className="fill-[rgba(245,245,245,0.92)] stroke-[rgba(0,0,0,0.14)]"
      />
      {children}
    </PopoverPrimitive.Content>
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverTrigger, PopoverContent };

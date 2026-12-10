// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '@/lib/utils';

const TooltipProvider = TooltipPrimitive.Provider;
const Tooltip = TooltipPrimitive.Root;
const TooltipTrigger = TooltipPrimitive.Trigger;

/**
 * OS X Yosemite Help Tag (HIG pp. 29, 273-274):
 * Soft cream/warm-light rectangular card, 11px regular font, concise verb-first fragment.
 */
const TooltipContent = React.forwardRef<
  React.ComponentRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 5, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-[98] max-w-[260px] rounded-[3px] border border-black/18 bg-[#FFFCEB] px-2 py-1 text-[11px] leading-[14px] text-[rgba(0,0,0,0.85)] shadow-[0_2px_6px_rgba(0,0,0,0.16)] select-none',
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };

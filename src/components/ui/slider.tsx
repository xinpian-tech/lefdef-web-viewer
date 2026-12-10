// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { cn } from '@/lib/utils';

export const Slider = React.forwardRef<
  React.ComponentRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      'relative flex w-full touch-none select-none items-center h-4 cursor-default',
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-[4px] w-full grow overflow-hidden rounded-full bg-black/16 border border-black/10">
      <SliderPrimitive.Range className="absolute h-full bg-[#0A64FF]" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block h-[13px] w-[13px] rounded-full border border-black/28 bg-[linear-gradient(180deg,#FFFFFF_0%,#ECECEC_100%)] shadow-[0_1px_2px_rgba(0,0,0,0.22)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] cursor-default" />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

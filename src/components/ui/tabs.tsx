// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
    variant?: 'toolbar' | 'body';
  }
>(({ className, variant = 'body', ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      'inline-flex items-center rounded-[4px] border border-[rgba(0,0,0,0.18)] overflow-hidden select-none',
      variant === 'toolbar'
        ? 'h-[22px] bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] shadow-[0_1px_0_rgba(255,255,255,0.5)]'
        : 'h-[18px] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]',
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & {
    variant?: 'toolbar' | 'body';
  }
>(({ className, variant = 'body', ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex items-center justify-center border-r border-[rgba(0,0,0,0.14)] last:border-r-0 font-normal text-[rgba(0,0,0,0.82)] transition-colors outline-none cursor-default focus-visible:shadow-[inset_0_0_0_2px_var(--hig-accent)] disabled:opacity-40 disabled:pointer-events-none',
      variant === 'toolbar'
        ? 'h-full px-2.5 text-[12px] data-[state=active]:bg-[#6E6E6E] data-[state=active]:text-white'
        : 'h-full px-1 text-[11px] flex-1 min-w-0 whitespace-nowrap overflow-hidden gap-1 data-[state=active]:bg-[#6E6E6E] data-[state=active]:text-white',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };

// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as MenubarPrimitive from '@radix-ui/react-menubar';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const MenubarMenu: typeof MenubarPrimitive.Menu = MenubarPrimitive.Menu;
const MenubarGroup = MenubarPrimitive.Group;
const MenubarPortal = MenubarPrimitive.Portal;
const MenubarSub = MenubarPrimitive.Sub;
const MenubarRadioGroup = MenubarPrimitive.RadioGroup;

const Menubar = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <MenubarPrimitive.Root
    ref={ref}
    className={cn(
      'osx-menubar flex items-center px-2 select-none text-[13px] text-[rgba(0,0,0,0.88)] z-50 shrink-0',
      className,
    )}
    {...props}
  />
));
Menubar.displayName = MenubarPrimitive.Root.displayName;

const MenubarTrigger = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <MenubarPrimitive.Trigger
    ref={ref}
    className={cn(
      'flex items-center h-[22px] px-2.5 text-[13px] leading-[22px] font-normal text-[rgba(0,0,0,0.88)] outline-none cursor-default data-[state=open]:bg-[#0A64FF] data-[state=open]:text-white focus-visible:bg-[#0A64FF] focus-visible:text-white',
      className,
    )}
    {...props}
  />
));
MenubarTrigger.displayName = MenubarPrimitive.Trigger.displayName;

const MenubarSubTrigger = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.SubTrigger>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.SubTrigger
    ref={ref}
    className={cn(
      'relative flex h-[22px] items-center justify-between pl-6 pr-2.5 text-[13px] leading-[22px] outline-none select-none cursor-default text-[rgba(0,0,0,0.85)] data-[highlighted]:bg-[#0A64FF] data-[highlighted]:text-white data-[state=open]:bg-[#0A64FF] data-[state=open]:text-white data-[disabled]:text-[rgba(0,0,0,0.28)] data-[disabled]:pointer-events-none',
      className,
    )}
    {...props}
  >
    <span>{children}</span>
    <ChevronRight className="h-3.5 w-3.5 ml-4 opacity-75" />
  </MenubarPrimitive.SubTrigger>
));
MenubarSubTrigger.displayName = MenubarPrimitive.SubTrigger.displayName;

const MenubarSubContent = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <MenubarPrimitive.SubContent
    ref={ref}
    sideOffset={-2}
    alignOffset={-4}
    className={cn(
      'osx-frosted-surface z-[95] min-w-[180px] rounded-[5px] py-1 text-[13px] text-[rgba(0,0,0,0.85)]',
      className,
    )}
    {...props}
  />
));
MenubarSubContent.displayName = MenubarPrimitive.SubContent.displayName;

const MenubarContent = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Content>
>(({ className, align = 'start', alignOffset = -2, sideOffset = 0, ...props }, ref) => (
  <MenubarPrimitive.Portal>
    <MenubarPrimitive.Content
      ref={ref}
      align={align}
      alignOffset={alignOffset}
      sideOffset={sideOffset}
      className={cn(
        'osx-frosted-surface z-[95] min-w-[210px] rounded-[5px] rounded-tl-none py-1 text-[13px] text-[rgba(0,0,0,0.85)]',
        className,
      )}
      {...props}
    />
  </MenubarPrimitive.Portal>
));
MenubarContent.displayName = MenubarPrimitive.Content.displayName;

const MenubarItem = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Item> & { inset?: boolean }
>(({ className, inset = true, ...props }, ref) => (
  <MenubarPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex h-[22px] items-center justify-between pr-3 text-[13px] leading-[22px] outline-none select-none cursor-default text-[rgba(0,0,0,0.85)] data-[highlighted]:bg-[#0A64FF] data-[highlighted]:text-white data-[disabled]:text-[rgba(0,0,0,0.28)] data-[disabled]:pointer-events-none',
      inset ? 'pl-6' : 'pl-3',
      className,
    )}
    {...props}
  />
));
MenubarItem.displayName = MenubarPrimitive.Item.displayName;

const MenubarCheckboxItem = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
  <MenubarPrimitive.CheckboxItem
    ref={ref}
    checked={checked}
    className={cn(
      'relative flex h-[22px] items-center justify-between pl-6 pr-3 text-[13px] leading-[22px] outline-none select-none cursor-default text-[rgba(0,0,0,0.85)] data-[highlighted]:bg-[#0A64FF] data-[highlighted]:text-white data-[disabled]:text-[rgba(0,0,0,0.28)] data-[disabled]:pointer-events-none',
      className,
    )}
    {...props}
  >
    <span className="absolute left-1.5 flex h-3.5 w-3.5 items-center justify-center">
      <MenubarPrimitive.ItemIndicator>
        <Check className="h-3 w-3" strokeWidth={2.75} />
      </MenubarPrimitive.ItemIndicator>
    </span>
    {children}
  </MenubarPrimitive.CheckboxItem>
));
MenubarCheckboxItem.displayName = MenubarPrimitive.CheckboxItem.displayName;

const MenubarRadioItem = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <MenubarPrimitive.RadioItem
    ref={ref}
    className={cn(
      'relative flex h-[22px] items-center justify-between pl-6 pr-3 text-[13px] leading-[22px] outline-none select-none cursor-default text-[rgba(0,0,0,0.85)] data-[highlighted]:bg-[#0A64FF] data-[highlighted]:text-white data-[disabled]:text-[rgba(0,0,0,0.28)] data-[disabled]:pointer-events-none',
      className,
    )}
    {...props}
  >
    <span className="absolute left-1.5 flex h-3.5 w-3.5 items-center justify-center">
      <MenubarPrimitive.ItemIndicator>
        <Check className="h-3 w-3" strokeWidth={2.75} />
      </MenubarPrimitive.ItemIndicator>
    </span>
    {children}
  </MenubarPrimitive.RadioItem>
));
MenubarRadioItem.displayName = MenubarPrimitive.RadioItem.displayName;

const MenubarSeparator = React.forwardRef<
  React.ComponentRef<typeof MenubarPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof MenubarPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <MenubarPrimitive.Separator
    ref={ref}
    className={cn('my-1 h-px bg-[rgba(0,0,0,0.10)]', className)}
    {...props}
  />
));
MenubarSeparator.displayName = MenubarPrimitive.Separator.displayName;

const MenubarShortcut: React.FC<React.HTMLAttributes<HTMLSpanElement>> = ({
  className,
  ...props
}) => (
  <span
    className={cn(
      'ml-6 text-[12px] tracking-[0.02em] opacity-60 group-data-[highlighted]:opacity-100 tabular-nums',
      className,
    )}
    {...props}
  />
);

export {
  Menubar,
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
  MenubarSeparator,
  MenubarCheckboxItem,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarPortal,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarGroup,
  MenubarSub,
  MenubarShortcut,
};

// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn('fixed inset-0 z-[75] bg-black/28 backdrop-blur-[1px]', className)}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  title?: string;
  subtitle?: string;
}

/**
 * Clean web modal card styled with Yosemite control geometry, clear borders,
 * colon-aligned form rhythm, and a web-standard header close button (no desktop traffic lights).
 */
const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, title, subtitle, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed left-1/2 top-1/2 z-[80] w-[calc(100vw-24px)] max-w-lg max-h-[88dvh] -translate-x-1/2 -translate-y-1/2 rounded-[6px] bg-[#F6F6F6] border border-black/16 shadow-[var(--hig-shadow-window-active)] overflow-y-auto outline-none flex flex-col',
        className,
      )}
      {...props}
    >
      {title !== undefined && (
        <div className="px-5 py-3 shrink-0 flex items-center justify-between gap-4 bg-white border-b border-black/10 select-none">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-[14px] font-semibold text-[rgba(0,0,0,0.88)] leading-[18px] truncate">
              {title}
            </DialogPrimitive.Title>
            {subtitle && (
              <p className="text-[11px] text-[rgba(0,0,0,0.52)] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close dialog"
            className="w-6 h-6 rounded-[4px] inline-flex items-center justify-center text-[rgba(0,0,0,0.52)] hover:bg-black/6 hover:text-[rgba(0,0,0,0.85)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] cursor-default shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </DialogPrimitive.Close>
        </div>
      )}
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogDescription,
};

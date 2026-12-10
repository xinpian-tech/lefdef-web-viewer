// SPDX-License-Identifier: MIT

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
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
    className={cn('fixed inset-0 z-[75] bg-black/22', className)}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  windowTitle?: string;
  modeless?: boolean;
  hideCloseTrafficLight?: boolean;
}

/**
 * Standalone OS X Yosemite Window Dialog / Info Panel / Preferences Window.
 * Uses a 22px opaque title bar with active close traffic light and #ECECEC body.
 */
const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, windowTitle, modeless = false, hideCloseTrafficLight = false, ...props }, ref) => {
  const inner = (
    <DialogPrimitive.Content
      ref={ref}
      onEscapeKeyDown={(e) => {
        if (props.onEscapeKeyDown) props.onEscapeKeyDown(e);
      }}
      className={cn(
        'fixed left-1/2 top-1/2 z-[80] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[6px] bg-[#ECECEC] border border-black/18 shadow-[var(--hig-shadow-window-active)] overflow-hidden outline-none flex flex-col',
        className,
      )}
      {...props}
    >
      {windowTitle !== undefined && (
        <div className="h-[22px] shrink-0 px-2.5 flex items-center bg-[linear-gradient(180deg,#EBEBEB_0%,#DBDBDB_100%)] border-b border-black/14 select-none">
          {!hideCloseTrafficLight && (
            <div className="osx-traffic-lights" role="group" aria-label="Window controls">
              <DialogPrimitive.Close
                aria-label="Close window"
                className="osx-traffic-light osx-traffic-light--close"
              >
                ×
              </DialogPrimitive.Close>
              <button
                type="button"
                disabled
                aria-label="Minimize disabled"
                className="osx-traffic-light"
              />
              <button
                type="button"
                disabled
                aria-label="Zoom disabled"
                className="osx-traffic-light"
              />
            </div>
          )}
          <DialogPrimitive.Title className="mx-auto text-[13px] font-normal text-[#4D4D4D] leading-[22px] truncate pr-8">
            {windowTitle}
          </DialogPrimitive.Title>
        </div>
      )}
      {children}
    </DialogPrimitive.Content>
  );

  return (
    <DialogPortal>
      {!modeless && <DialogOverlay />}
      {inner}
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

/**
 * Document-Modal Sheet (HIG pp. 151-153):
 * Emerges borderless directly beneath the window toolbar inside the window stage,
 * blocking only the owning document pane while leaving menu bar & app chrome clear.
 */
export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container: HTMLElement | null;
  children: React.ReactNode;
  className?: string;
  testId?: string;
}

export const DocumentSheet: React.FC<SheetProps> = ({
  open,
  onOpenChange,
  container,
  children,
  className,
  testId,
}) => {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.metaKey && e.key === '.')) {
        e.preventDefault();
        e.stopPropagation();
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <DialogPrimitive.Portal container={container ?? undefined}>
        <div
          className="absolute inset-0 z-40 bg-black/22"
          aria-hidden="true"
          onClick={() => onOpenChange(false)}
        />
        <DialogPrimitive.Content
          data-testid={testId}
          aria-modal="true"
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            'osx-sheet z-50 w-[440px] max-w-[94%] p-[20px] text-[13px] text-[rgba(0,0,0,0.85)] outline-none flex flex-col max-h-[92%] overflow-hidden',
            className,
          )}
        >
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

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

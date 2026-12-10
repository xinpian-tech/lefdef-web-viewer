// SPDX-License-Identifier: MIT

import React from 'react';
import { ExternalLink } from 'lucide-react';
import { AppIcon } from '@/components/icons/AppIcon';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog';
import { useViewerStore } from '@/store/useViewerStore';

export const AboutAndAlertModals: React.FC = () => {
  const {
    showAboutModal,
    setShowAboutModal,
    showShortcutsModal,
    setShowShortcutsModal,
    alertDialog,
    setAlertDialog,
  } = useViewerStore();

  const shortcuts = [
    { keys: '⌘K', label: 'Search commands' },
    { keys: '⌘O', label: 'Open LEF, DEF, tech, or DRC files' },
    { keys: '⌘,', label: 'Open Preferences' },
    { keys: '⇧⌘E', label: 'Export PNG image' },
    { keys: '⇧⌘D', label: 'Run Design Rule Check' },
    { keys: '⌥⌘S', label: 'Show or hide Navigator sidebar' },
    { keys: '⌥⌘I', label: 'Show or hide Layer Inspector' },
    { keys: 'V / Z / M / A', label: 'Select, Box Zoom, Ruler, or Area tool' },
    { keys: 'S', label: 'Toggle geometry snapping' },
    { keys: 'F', label: 'Fit layout bounds to view' },
    { keys: 'Esc', label: 'Cancel active ruler or close dialog' },
  ];

  return (
    <>
      <Dialog open={showAboutModal} onOpenChange={setShowAboutModal}>
        <DialogContent title="About LEF/DEF Viewer" className="max-w-[340px]">
          <DialogDescription className="sr-only">
            About LEF/DEF Viewer version and license information
          </DialogDescription>
          <div className="p-[20px] flex flex-col items-center text-center gap-2">
            <AppIcon size={64} />
            <div className="text-[14px] font-bold text-[rgba(0,0,0,0.88)] mt-1">LEF/DEF Viewer</div>
            <div className="text-[11px] text-[rgba(0,0,0,0.55)] tabular-nums">Version 1.0.0</div>
            <p className="text-[11px] leading-[15px] text-[rgba(0,0,0,0.72)] mt-1">
              Client-side static LEF 5.8, DEF 5.8, technology layer, DRC inspection, and layout
              export application.
            </p>
            <a
              href="https://github.com/xinpian-tech/lefdef-web-viewer"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="about-github-link"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0A64FF] hover:underline mt-0.5"
            >
              <ExternalLink className="w-3 h-3" />
              <span>github.com/xinpian-tech/lefdef-web-viewer</span>
            </a>
            <div className="text-[10px] text-[rgba(0,0,0,0.45)] pt-2">
              MIT License · Modular @lefdef Engine
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showShortcutsModal} onOpenChange={setShowShortcutsModal}>
        <DialogContent title="Keyboard Shortcuts" className="max-w-[420px]">
          <DialogDescription className="sr-only">
            Keyboard shortcuts reference
          </DialogDescription>
          <div className="p-[20px]">
            <div className="rounded-[4px] border border-[#C6C6C6] bg-white divide-y divide-[rgba(0,0,0,0.06)] text-[12px]">
              {shortcuts.map((row) => (
                <div key={row.keys} className="px-3 py-1.5 flex items-center justify-between gap-4">
                  <span className="text-[rgba(0,0,0,0.85)]">{row.label}</span>
                  <kbd className="font-mono text-[11px] text-[rgba(0,0,0,0.68)] tabular-nums">
                    {row.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={alertDialog !== null}
        onOpenChange={(open) => {
          if (!open) setAlertDialog(null);
        }}
      >
        <AlertDialogContent>
          <div className="grid grid-cols-[64px_1fr] gap-4 px-[20px] pt-4 pb-3.5">
            <AppIcon size={64} />
            <div>
              <AlertDialogTitle>{alertDialog?.title}</AlertDialogTitle>
              <AlertDialogDescription>{alertDialog?.description}</AlertDialogDescription>
            </div>
          </div>
          <div className="px-[20px] pb-[18px] flex items-center justify-end gap-[12px]">
            {alertDialog?.onAction ? (
              <>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  buttonVariant={alertDialog.caution ? 'destructive' : 'default'}
                  onClick={() => {
                    alertDialog.onAction?.();
                    setAlertDialog(null);
                  }}
                >
                  {alertDialog.actionLabel}
                </AlertDialogAction>
              </>
            ) : (
              <AlertDialogAction buttonVariant="default" onClick={() => setAlertDialog(null)}>
                {alertDialog?.actionLabel ?? 'Done'}
              </AlertDialogAction>
            )}
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

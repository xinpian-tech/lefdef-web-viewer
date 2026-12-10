// SPDX-License-Identifier: MIT

import React, { useCallback, useEffect, useRef } from 'react';

export interface ResizableScrollListProps {
  id: 'components' | 'pins' | 'nets';
  label: string;
  height: number | null;
  defaultMaxHeight: number;
  minHeight?: number;
  maxHeight?: number;
  onHeightChange: (next: number | null) => void;
  children: React.ReactNode;
}

export const ResizableScrollList: React.FC<ResizableScrollListProps> = ({
  id,
  label,
  height,
  defaultMaxHeight,
  minHeight = 44,
  maxHeight = 560,
  onHeightChange,
  children,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();

      cleanupDragRef.current?.();

      const startHeight =
        listRef.current?.getBoundingClientRect().height ?? height ?? defaultMaxHeight;
      const startY = e.clientY;
      const prevBodyCursor = document.body.style.cursor;
      document.body.style.cursor = 'ns-resize';

      const onPointerMove = (ev: PointerEvent) => {
        const next = Math.round(
          Math.min(maxHeight, Math.max(minHeight, startHeight + (ev.clientY - startY))),
        );
        onHeightChange(next);
      };

      const finish = () => {
        document.body.style.cursor = prevBodyCursor;
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        cleanupDragRef.current = null;
      };

      cleanupDragRef.current = finish;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [defaultMaxHeight, height, maxHeight, minHeight, onHeightChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const current =
        height ??
        Math.round(listRef.current?.getBoundingClientRect().height ?? defaultMaxHeight);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        onHeightChange(Math.min(maxHeight, current + 16));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onHeightChange(Math.max(minHeight, current - 16));
      } else if (e.key === 'Home' || e.key === 'Backspace') {
        e.preventDefault();
        onHeightChange(null);
      }
    },
    [defaultMaxHeight, height, maxHeight, minHeight, onHeightChange],
  );

  return (
    <div className="rounded-[3px] bg-white border border-[#C6C6C6] flex flex-col">
      <div
        ref={listRef}
        data-testid={`def-${id}-scroll-list`}
        style={height !== null ? { height: `${height}px` } : { maxHeight: `${defaultMaxHeight}px` }}
        className="overflow-y-auto divide-y divide-[rgba(0,0,0,0.05)]"
      >
        {children}
      </div>

      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={`Resize ${label} list height`}
        aria-valuenow={Math.round(height ?? defaultMaxHeight)}
        aria-valuemin={minHeight}
        aria-valuemax={maxHeight}
        tabIndex={0}
        data-testid={`resize-handle-${id}`}
        title="Drag border to resize list height (double-click to reset)"
        onPointerDown={handlePointerDown}
        onDoubleClick={() => onHeightChange(null)}
        onKeyDown={handleKeyDown}
        className="group/resize relative h-[6px] shrink-0 bg-[#F4F4F5] hover:bg-[#E8F0FE] active:bg-[#DCEAFE] border-t border-[rgba(0,0,0,0.09)] rounded-b-[2px] flex items-center justify-center touch-none select-none cursor-ns-resize outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#0A64FF]"
      >
        <span aria-hidden="true" className="absolute inset-x-0 -top-[3px] -bottom-[4px]" />
        <span
          aria-hidden="true"
          className="w-6 h-[2px] rounded-full bg-[rgba(0,0,0,0.22)] group-hover/resize:bg-[#0A64FF] group-active/resize:bg-[#0A64FF] transition-colors"
        />
      </div>
    </div>
  );
};

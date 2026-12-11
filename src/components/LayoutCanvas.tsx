// SPDX-License-Identifier: MIT

import React, { useEffect, useRef, useState } from 'react';
import type { BBox, Measurement } from '@lefdef/core';
import {
  LayoutRenderer,
  computeRulerMetrics,
  findSnapPoint,
  formatMicrons,
  panByScreenDelta,
  zoomAtScreenPoint,
  type HitResult,
  type RendererStats,
  type SnapResult,
} from '@lefdef/renderer';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { useCommandRegistry } from '@/commands/useCommandRegistry';
import { useViewerStore } from '@/store/useViewerStore';

export interface LayoutCanvasProps {
  onCursorWorldChange: (pt: [number, number] | null) => void;
  onStatsChange: (stats: RendererStats) => void;
}

export const LayoutCanvas: React.FC<LayoutCanvasProps> = ({
  onCursorWorldChange,
  onStatsChange,
}) => {
  const {
    scene,
    rendererRef,
    fitTrigger,
    restoreCamera,
    notifyCameraChange,
    layerStyles,
    techPreset,
    canvasTheme,
    tool,
    setTool,
    snapOptions,
    setSnapOptions,
    showCellDetails,
    showComponentText,
    showPinText,
    showFlightlines,
    showRows,
    showTracks,
    showGCell,
    showBlockages,
    showRegions,
    showDieArea,
    showComponents,
    showPins,
    showNets,
    showSpecialNets,
    showMinimap,
    selectedCells,
    selectedComponents,
    selectedPins,
    selectedNets,
    toggleSelectedComponent,
    toggleSelectedPin,
    toggleSelectedNet,
    toggleSelectedCell,
    setInspectedObject,
    measurements,
    addMeasurement,
    drcViolations,
    drcRunning,
    runBuiltInDrc,
    selectedDrcId,
    requestFitToView,
  } = useViewerStore();

  const { exportSvg } = useCommandRegistry();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const [hoverItem, setHoverItem] = useState<HitResult | null>(null);
  const [hoverScreen, setHoverScreen] = useState<[number, number] | null>(null);
  const [activeMeasurement, setActiveMeasurement] = useState<Measurement | null>(null);
  const [activeSnap, setActiveSnap] = useState<SnapResult | null>(null);
  const [rubberBandBox, setRubberBandBox] = useState<BBox | null>(null);

  const dragStateRef = useRef<{
    mode: 'none' | 'pan' | 'zoom-box';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ mode: 'none', startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false });

  const touchStateRef = useRef<{
    mode: 'none' | 'pan' | 'zoom-box' | 'pinch';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastDist: number;
    moved: boolean;
  }>({ mode: 'none', startX: 0, startY: 0, lastX: 0, lastY: 0, lastDist: 0, moved: false });

  const hoverThrottleRef = useRef<number>(0);

  const canvasBgHex = canvasTheme === 'light' ? '#fafafa' : '#10151e';

  // Initialize LayoutRenderer once
  useEffect(() => {
    const renderer = new LayoutRenderer({
      onStats: (stats) => {
        onStatsChange(stats);
      },
      onCameraChange: (cam) => {
        notifyCameraChange(cam);
      },
    });
    rendererRef.current = renderer;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const detach = renderer.attach(canvas, minimapRef.current);

    return () => {
      detach();
      rendererRef.current = null;
    };
  }, [notifyCameraChange, onStatsChange, rendererRef, showMinimap]);

  // Re-attach when minimap visibility toggles
  useEffect(() => {
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!renderer || !canvas) return;
    return renderer.attach(canvas, showMinimap ? minimapRef.current : null);
  }, [showMinimap, rendererRef]);

  // Sync scene
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setScene(scene);
  }, [scene, rendererRef]);

  // Fit on explicit trigger
  useEffect(() => {
    if (fitTrigger > 0) {
      rendererRef.current?.fitToView();
    }
  }, [fitTrigger, rendererRef]);

  // Restore saved camera position when switching back to a tab
  useEffect(() => {
    if (restoreCamera && rendererRef.current) {
      rendererRef.current.setCamera(restoreCamera.camera);
    }
  }, [restoreCamera, rendererRef]);

  // Sync RenderOptions
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setRenderOptions({
      layerStyles,
      preset: techPreset,
      showGrid: true,
      showRows,
      showTracks,
      showGCellGrid: showGCell,
      showDieArea,
      showBlockages,
      showRegions,
      showComponents,
      showPins,
      showObs: showCellDetails,
      showRoutes: showNets,
      showSpecialNets,
      showVias: showNets || showSpecialNets,
      showLabels: showComponentText || showPinText,
      showComponentLabels: showComponentText,
      showPinLabels: showPinText,
      showFlightlines,
      showDrc: drcViolations.length > 0,
      showMeasurements: true,
      backgroundColor: canvasBgHex,
      selectedComponents,
      selectedNets,
      selectedPins,
      selectedMacros: selectedCells,
      measurements,
      activeMeasurement,
      drcViolations,
      selectedDrcId,
      rubberBandBox,
      hoverItem,
      activeSnap,
    });
  }, [
    rendererRef,
    layerStyles,
    techPreset,
    canvasBgHex,
    showRows,
    showTracks,
    showGCell,
    showDieArea,
    showBlockages,
    showRegions,
    showComponents,
    showPins,
    showCellDetails,
    showNets,
    showSpecialNets,
    showComponentText,
    showPinText,
    showFlightlines,
    drcViolations,
    selectedComponents,
    selectedNets,
    selectedPins,
    selectedCells,
    measurements,
    activeMeasurement,
    selectedDrcId,
    rubberBandBox,
    hoverItem,
    activeSnap,
  ]);

  // Canvas tool keyboard shortcuts (bare letter keys guarded away from editable fields & modifiers)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        requestFitToView();
      } else if (e.key === 'v' || e.key === 'V') {
        setTool('select');
      } else if (e.key === 'z' || e.key === 'Z') {
        setTool('zoom-box');
      } else if (e.key === 'm' || e.key === 'M') {
        setTool('ruler');
      } else if (e.key === 'a' || e.key === 'A') {
        setTool('area');
      } else if (e.key === 's' || e.key === 'S') {
        setSnapOptions((s) => ({ ...s, enabled: !s.enabled }));
      } else if (e.key === 'Escape') {
        setActiveMeasurement(null);
        setRubberBandBox(null);
        if (tool !== 'select') setTool('select');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestFitToView, setTool, setSnapOptions, tool]);

  const getLocalPos = (e: React.MouseEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const getTouchLocalPos = (
    touch: React.Touch,
    el: HTMLCanvasElement,
  ): [number, number] => {
    const rect = el.getBoundingClientRect();
    return [touch.clientX - rect.left, touch.clientY - rect.top];
  };

  const resolveSnapPoint = (sx: number, sy: number, shiftKey: boolean): SnapResult => {
    const renderer = rendererRef.current;
    if (!renderer) {
      return { point: [0, 0], snapped: false, kind: 'none' };
    }
    const raw = renderer.screenToWorld(sx, sy);
    const cam = renderer.getCamera();
    return findSnapPoint(
      raw,
      scene,
      cam.zoom,
      { ...snapOptions, ortho: snapOptions.ortho || shiftKey },
      activeMeasurement?.start,
    );
  };

  const handleMeasurementTap = (sx: number, sy: number, shiftKey: boolean) => {
    const snap = resolveSnapPoint(sx, sy, shiftKey);
    if (!activeMeasurement) {
      setActiveMeasurement({
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: tool === 'area' ? 'area' : 'ruler',
        start: snap.point,
        end: snap.point,
        visible: true,
      });
    } else {
      const finalized: Measurement = {
        ...activeMeasurement,
        end: snap.point,
      };
      addMeasurement(finalized);
      setActiveMeasurement(null);
      setActiveSnap(null);
    }
  };

  const inspectAndSelectAt = (sx: number, sy: number) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const hit = renderer.hitTest(sx, sy);
    setInspectedObject(hit);
    if (hit) {
      if (hit.kind === 'component') {
        toggleSelectedComponent(hit.name);
      } else if (hit.kind === 'defPin') {
        toggleSelectedPin(hit.name);
      } else if (hit.kind === 'segment' || hit.kind === 'routeRect' || hit.kind === 'via') {
        if (hit.netName) toggleSelectedNet(hit.netName);
      } else if (hit.kind === 'macro') {
        toggleSelectedCell(hit.name);
      }
    }
  };

  const updateZoomBox = (startX: number, startY: number, sx: number, sy: number) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const p1 = renderer.screenToWorld(startX, startY);
    const p2 = renderer.screenToWorld(sx, sy);
    setRubberBandBox({
      minX: Math.min(p1[0], p2[0]),
      minY: Math.min(p1[1], p2[1]),
      maxX: Math.max(p1[0], p2[0]),
      maxY: Math.max(p1[1], p2[1]),
    });
  };

  const commitZoomBox = () => {
    const renderer = rendererRef.current;
    if (
      renderer &&
      rubberBandBox &&
      rubberBandBox.maxX - rubberBandBox.minX > 1e-4 &&
      rubberBandBox.maxY - rubberBandBox.minY > 1e-4
    ) {
      renderer.focusBBox(rubberBandBox, 0.95);
    }
    setRubberBandBox(null);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const [sx, sy] = getLocalPos(e);

    if (e.button === 1 || (e.button === 0 && (tool === 'select' || e.altKey))) {
      dragStateRef.current = {
        mode: 'pan',
        startX: sx,
        startY: sy,
        lastX: sx,
        lastY: sy,
        moved: false,
      };
      return;
    }

    if (e.button === 0 && tool === 'zoom-box') {
      dragStateRef.current = {
        mode: 'zoom-box',
        startX: sx,
        startY: sy,
        lastX: sx,
        lastY: sy,
        moved: false,
      };
      return;
    }

    if (e.button === 0 && (tool === 'ruler' || tool === 'area')) {
      handleMeasurementTap(sx, sy, e.shiftKey);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const [sx, sy] = getLocalPos(e);
    const worldPt = renderer.screenToWorld(sx, sy);
    onCursorWorldChange(worldPt);

    const drag = dragStateRef.current;
    if (drag.mode === 'pan') {
      const dx = sx - drag.lastX;
      const dy = sy - drag.lastY;
      if (Math.hypot(sx - drag.startX, sy - drag.startY) > 3) {
        drag.moved = true;
      }
      drag.lastX = sx;
      drag.lastY = sy;
      const cam = renderer.getCamera();
      renderer.setCamera(panByScreenDelta(cam, dx, dy));
      return;
    }

    if (drag.mode === 'zoom-box') {
      drag.lastX = sx;
      drag.lastY = sy;
      if (Math.hypot(sx - drag.startX, sy - drag.startY) > 4) {
        drag.moved = true;
      }
      updateZoomBox(drag.startX, drag.startY, sx, sy);
      return;
    }

    if (tool === 'ruler' || tool === 'area') {
      const snap = resolveSnapPoint(sx, sy, e.shiftKey);
      setActiveSnap(snap);
      if (activeMeasurement) {
        setActiveMeasurement((prev) => (prev ? { ...prev, end: snap.point } : null));
      }
      return;
    } else if (activeSnap) {
      setActiveSnap(null);
    }

    const now = performance.now();
    if (now - hoverThrottleRef.current > 45) {
      hoverThrottleRef.current = now;
      const hit = renderer.hitTest(sx, sy);
      setHoverItem(hit);
      setHoverScreen(hit ? [sx, sy] : null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const [sx, sy] = getLocalPos(e);

    if (drag.mode === 'zoom-box' && drag.moved) {
      commitZoomBox();
    } else if (drag.mode === 'pan' && !drag.moved && e.button === 0) {
      inspectAndSelectAt(sx, sy);
    }

    dragStateRef.current = {
      mode: 'none',
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    if (e.touches.length === 2) {
      const [x1, y1] = getTouchLocalPos(e.touches[0], e.currentTarget);
      const [x2, y2] = getTouchLocalPos(e.touches[1], e.currentTarget);
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const dist = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
      setRubberBandBox(null);
      touchStateRef.current = {
        mode: 'pinch',
        startX: midX,
        startY: midY,
        lastX: midX,
        lastY: midY,
        lastDist: dist,
        moved: true,
      };
      return;
    }

    if (e.touches.length === 1) {
      const [sx, sy] = getTouchLocalPos(e.touches[0], e.currentTarget);
      onCursorWorldChange(renderer.screenToWorld(sx, sy));
      touchStateRef.current = {
        mode: tool === 'zoom-box' ? 'zoom-box' : 'pan',
        startX: sx,
        startY: sy,
        lastX: sx,
        lastY: sy,
        lastDist: 0,
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const ts = touchStateRef.current;

    if (e.touches.length === 2) {
      const [x1, y1] = getTouchLocalPos(e.touches[0], e.currentTarget);
      const [x2, y2] = getTouchLocalPos(e.touches[1], e.currentTarget);
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const dist = Math.max(1, Math.hypot(x2 - x1, y2 - y1));

      if (ts.mode !== 'pinch') {
        touchStateRef.current = {
          mode: 'pinch',
          startX: midX,
          startY: midY,
          lastX: midX,
          lastY: midY,
          lastDist: dist,
          moved: true,
        };
        return;
      }

      const dx = midX - ts.lastX;
      const dy = midY - ts.lastY;
      const factor = dist / Math.max(1, ts.lastDist);
      const canvas = canvasRef.current;
      const w = canvas?.clientWidth || 800;
      const h = canvas?.clientHeight || 600;

      let cam = renderer.getCamera();
      if (dx !== 0 || dy !== 0) {
        cam = panByScreenDelta(cam, dx, dy);
      }
      if (Math.abs(factor - 1) > 1e-4) {
        cam = zoomAtScreenPoint(cam, midX, midY, factor, w, h);
      }
      renderer.setCamera(cam);

      ts.lastX = midX;
      ts.lastY = midY;
      ts.lastDist = dist;
      return;
    }

    if (e.touches.length === 1 && (ts.mode === 'pan' || ts.mode === 'zoom-box')) {
      const [sx, sy] = getTouchLocalPos(e.touches[0], e.currentTarget);
      onCursorWorldChange(renderer.screenToWorld(sx, sy));

      if (!ts.moved && Math.hypot(sx - ts.startX, sy - ts.startY) > 6) {
        ts.moved = true;
      }

      if (ts.mode === 'zoom-box') {
        ts.lastX = sx;
        ts.lastY = sy;
        if (ts.moved) {
          updateZoomBox(ts.startX, ts.startY, sx, sy);
        }
        return;
      }

      if (ts.moved) {
        const dx = sx - ts.lastX;
        const dy = sy - ts.lastY;
        ts.lastX = sx;
        ts.lastY = sy;
        renderer.setCamera(panByScreenDelta(renderer.getCamera(), dx, dy));
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const ts = touchStateRef.current;

    if (e.touches.length === 1 && ts.mode === 'pinch') {
      const [sx, sy] = getTouchLocalPos(e.touches[0], e.currentTarget);
      touchStateRef.current = {
        mode: 'pan',
        startX: sx,
        startY: sy,
        lastX: sx,
        lastY: sy,
        lastDist: 0,
        moved: true,
      };
      return;
    }

    if (e.touches.length > 0) return;

    if (ts.mode === 'zoom-box' && ts.moved) {
      commitZoomBox();
    } else if (!ts.moved && (ts.mode === 'pan' || ts.mode === 'zoom-box')) {
      if (tool === 'ruler' || tool === 'area') {
        handleMeasurementTap(ts.lastX, ts.lastY, false);
      } else {
        inspectAndSelectAt(ts.lastX, ts.lastY);
      }
    }

    onCursorWorldChange(null);
    touchStateRef.current = {
      mode: 'none',
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      lastDist: 0,
      moved: false,
    };
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!renderer || !canvas) return;
    const [sx, sy] = getLocalPos(e);
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const cam = renderer.getCamera();
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    renderer.setCamera(zoomAtScreenPoint(cam, sx, sy, factor, w, h));
  };

  const activeMetrics = activeMeasurement
    ? computeRulerMetrics(activeMeasurement, scene.dbuPerMicron || 1000)
    : null;

  const cursorClass =
    tool === 'ruler' || tool === 'area'
      ? 'cursor-crosshair'
      : tool === 'zoom-box'
        ? 'cursor-zoom-in'
        : 'cursor-grab active:cursor-grabbing';

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="relative w-full h-full overflow-hidden" style={{ backgroundColor: canvasBgHex }}>
          <canvas
            ref={canvasRef}
            data-testid="layout-canvas"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              onCursorWorldChange(null);
              setHoverItem(null);
              setHoverScreen(null);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onWheel={handleWheel}
            className={`w-full h-full block touch-none ${cursorClass}`}
          />

          {/* Yosemite Translucent Dark HUD Panel for active ruler (HIG pp. 148-149) */}
          {activeMeasurement && activeMetrics && (
            <div className="vibrant-dark absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-[5px] text-[11px] font-mono tabular-nums flex items-center gap-3 pointer-events-none">
              {activeMeasurement.kind === 'ruler' ? (
                <>
                  <span>Dist: {formatMicrons(activeMetrics.euclidean)}</span>
                  <span className="opacity-75">
                    dX: {formatMicrons(Math.abs(activeMetrics.dx))} · dY:{' '}
                    {formatMicrons(Math.abs(activeMetrics.dy))}
                  </span>
                  <span className="text-[#7CC4FF]">Manh: {formatMicrons(activeMetrics.manhattan)}</span>
                </>
              ) : (
                <>
                  <span>
                    {formatMicrons(Math.abs(activeMetrics.dx))} ×{' '}
                    {formatMicrons(Math.abs(activeMetrics.dy))}
                  </span>
                  <span className="text-[#7CC4FF]">Area: {activeMetrics.area.toFixed(3)} um²</span>
                </>
              )}
            </div>
          )}

          {/* Hover Translucent Dark HUD Tooltip */}
          {hoverItem && hoverScreen && tool === 'select' && (
            <div
              style={{
                left: Math.min(hoverScreen[0] + 14, (canvasRef.current?.clientWidth ?? 800) - 240),
                top: Math.max(8, hoverScreen[1] - 12),
              }}
              className="vibrant-dark absolute z-20 pointer-events-none max-w-[240px] rounded-[5px] px-2.5 py-1.5 text-[11px] font-mono tabular-nums"
            >
              <div className="text-[#7CC4FF] font-semibold truncate">{hoverItem.name}</div>
              <div className="opacity-80 flex flex-wrap gap-x-2 text-[10px]">
                <span className="uppercase">{hoverItem.kind}</span>
                {hoverItem.macroName && <span>macro: {hoverItem.macroName}</span>}
                {hoverItem.netName && <span>net: {hoverItem.netName}</span>}
                {hoverItem.layer && <span>layer: {hoverItem.layer}</span>}
              </div>
            </div>
          )}

          {/* Overview Minimap HUD */}
          {showMinimap && (
            <div className="vibrant-dark absolute bottom-3 right-3 z-20 rounded-[5px] overflow-hidden">
              <canvas
                ref={minimapRef}
                width={168}
                height={118}
                className="w-[168px] h-[118px] max-sm:w-[104px] max-sm:h-[76px] block pointer-events-none"
              />
            </div>
          )}
        </div>
      </ContextMenuTrigger>

      {/* Yosemite Contextual Menu (zero title header, zero shortcut glyphs per HIG pp. 73, 109-110) */}
      <ContextMenuContent>
        <ContextMenuItem onClick={requestFitToView}>Zoom to Fit</ContextMenuItem>
        <ContextMenuItem onClick={() => rendererRef.current?.zoomIn()}>Zoom In</ContextMenuItem>
        <ContextMenuItem onClick={() => rendererRef.current?.zoomOut()}>Zoom Out</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => setTool('select')}>Select and Pan</ContextMenuItem>
        <ContextMenuItem onClick={() => setTool('ruler')}>Distance Ruler</ContextMenuItem>
        <ContextMenuItem onClick={() => setTool('area')}>Area Measurement</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem disabled={drcRunning} onClick={() => void runBuiltInDrc()}>
          Run Design Rule Check
        </ContextMenuItem>
        <ContextMenuItem onClick={exportSvg}>Export Vector SVG</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

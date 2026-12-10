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
import { useViewerStore } from '../store/useViewerStore';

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
    layerStyles,
    techPreset,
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
    selectedDrcId,
    requestFitToView,
  } = useViewerStore();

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

  const hoverThrottleRef = useRef<number>(0);

  // Initialize LayoutRenderer once
  useEffect(() => {
    const renderer = new LayoutRenderer({
      onStats: (stats) => {
        onStatsChange(stats);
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
  }, [onStatsChange, rendererRef, showMinimap]);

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
      showFlightlines,
      showDrc: drcViolations.length > 0,
      showMeasurements: true,
      backgroundColor: '#020617',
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const [sx, sy] = getLocalPos(e);

    // Middle mouse button or Alt+drag always pans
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
      const snap = resolveSnapPoint(sx, sy, e.shiftKey);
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
      }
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
      const p1 = renderer.screenToWorld(drag.startX, drag.startY);
      const p2 = renderer.screenToWorld(sx, sy);
      setRubberBandBox({
        minX: Math.min(p1[0], p2[0]),
        minY: Math.min(p1[1], p2[1]),
        maxX: Math.max(p1[0], p2[0]),
        maxY: Math.max(p1[1], p2[1]),
      });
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

    // Throttle hover hit-testing for 60fps smoothness
    const now = performance.now();
    if (now - hoverThrottleRef.current > 45) {
      hoverThrottleRef.current = now;
      const hit = renderer.hitTest(sx, sy);
      setHoverItem(hit);
      setHoverScreen(hit ? [sx, sy] : null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    const drag = dragStateRef.current;
    const [sx, sy] = getLocalPos(e);

    if (drag.mode === 'zoom-box' && drag.moved && renderer && rubberBandBox) {
      if (
        rubberBandBox.maxX - rubberBandBox.minX > 1e-4 &&
        rubberBandBox.maxY - rubberBandBox.minY > 1e-4
      ) {
        renderer.focusBBox(rubberBandBox, 0.95);
      }
      setRubberBandBox(null);
    } else if (drag.mode === 'pan' && !drag.moved && renderer && e.button === 0) {
      // Single click: inspect & select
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
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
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
        onWheel={handleWheel}
        className={`w-full h-full block ${cursorClass}`}
      />

      {/* Active Measurement HUD */}
      {activeMeasurement && activeMetrics && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-slate-900/95 border border-amber-400/40 shadow-xl text-xs font-mono text-amber-200 flex items-center gap-3 pointer-events-none">
          {activeMeasurement.kind === 'ruler' ? (
            <>
              <span>Dist: {formatMicrons(activeMetrics.euclidean)}</span>
              <span className="text-slate-400">
                dX: {formatMicrons(Math.abs(activeMetrics.dx))} dY:{' '}
                {formatMicrons(Math.abs(activeMetrics.dy))}
              </span>
              <span className="text-cyan-300">Manh: {formatMicrons(activeMetrics.manhattan)}</span>
            </>
          ) : (
            <>
              <span>
                {formatMicrons(Math.abs(activeMetrics.dx))} ×{' '}
                {formatMicrons(Math.abs(activeMetrics.dy))}
              </span>
              <span className="text-cyan-300">Area: {activeMetrics.area.toFixed(3)} um²</span>
            </>
          )}
        </div>
      )}

      {/* Hover Tooltip */}
      {hoverItem && hoverScreen && tool === 'select' && (
        <div
          style={{
            left: Math.min(hoverScreen[0] + 14, (canvasRef.current?.clientWidth ?? 800) - 240),
            top: Math.max(8, hoverScreen[1] - 12),
          }}
          className="absolute z-20 pointer-events-none max-w-[240px] rounded-lg bg-slate-900/95 border border-slate-700 px-2.5 py-1.5 shadow-xl text-[11px] font-mono text-slate-200"
        >
          <div className="text-cyan-300 font-semibold truncate">{hoverItem.name}</div>
          <div className="text-slate-400 flex flex-wrap gap-x-2">
            <span className="uppercase">{hoverItem.kind}</span>
            {hoverItem.macroName && <span>macro: {hoverItem.macroName}</span>}
            {hoverItem.netName && <span>net: {hoverItem.netName}</span>}
            {hoverItem.layer && <span>layer: {hoverItem.layer}</span>}
          </div>
        </div>
      )}

      {/* Minimap */}
      {showMinimap && (
        <div className="absolute bottom-3 right-3 z-20 rounded-xl overflow-hidden border border-slate-700/90 bg-slate-950/90 shadow-2xl">
          <canvas
            ref={minimapRef}
            width={168}
            height={118}
            className="w-[168px] h-[118px] block pointer-events-none"
          />
        </div>
      )}
    </div>
  );
};

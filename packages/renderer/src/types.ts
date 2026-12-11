// SPDX-License-Identifier: MIT

import type {
  BBox,
  DefNetConnection,
  DefOrientation,
  DefPlacementType,
  DrcViolation,
  LayerStyle,
  LefMacro,
  Measurement,
  TechPresetName,
  ViewMode,
} from '@lefdef/core';
import type { FlatSpatialGrid } from '@lefdef/core';

export interface CameraState {
  centerX: number;
  centerY: number;
  zoom: number; // pixels per micron
}

export interface SceneRect {
  layerKey: string;
  bbox: BBox;
  label?: string;
  netName?: string;
  pinName?: string;
}

export interface ScenePolygon {
  layerKey: string;
  outer: Array<[number, number]>;
  holes: Array<Array<[number, number]>>;
  bbox: BBox;
  label?: string;
  netName?: string;
  pinName?: string;
}

export interface SceneSegment {
  layerKey: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  ext1?: number;
  ext2?: number;
  bbox: BBox;
  netName?: string;
  isSpecial: boolean;
  shape?: string;
  routingType?: string;
}

export interface ScenePath {
  layerKey: string;
  width: number;
  points: Array<[number, number]>;
  bbox: BBox;
  pinName?: string;
}

export interface MacroPinTemplate {
  name: string;
  direction: string;
  useType: string;
  shape: string;
  rects: SceneRect[];
  polygons: ScenePolygon[];
  paths: ScenePath[];
  center: [number, number] | null;
  bounds: BBox | null;
}

export interface MacroTemplate {
  name: string;
  className: string;
  sizeX: number;
  sizeY: number;
  pins: MacroPinTemplate[];
  pinMap: Map<string, MacroPinTemplate>;
  obsRects: SceneRect[];
  obsPolygons: ScenePolygon[];
}

export interface SceneMacroPlacement {
  id: number;
  name: string;
  className: string;
  macro: LefMacro;
  template: MacroTemplate;
  offsetX: number;
  offsetY: number;
  bbox: BBox;
  labelPos: [number, number];
  pinRects: SceneRect[];
  pinPolygons: ScenePolygon[];
  pinPaths: ScenePath[];
  obsRects: SceneRect[];
  obsPolygons: ScenePolygon[];
}

export interface SceneComponent {
  id: number;
  name: string;
  macroName: string;
  template: MacroTemplate | null;
  x: number;
  y: number;
  orientation: DefOrientation;
  placementType: DefPlacementType;
  bbox: BBox;
  isMissing: boolean;
  region?: string;
}

export interface SceneDefPin {
  name: string;
  netName: string;
  useType: string;
  direction: string;
  status: string;
  x: number;
  y: number;
  orientation: DefOrientation;
  rects: SceneRect[];
  polygons: ScenePolygon[];
  bbox: BBox;
  center: [number, number];
}

export interface SceneRow {
  name: string;
  siteName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  siteWidth: number;
  siteHeight: number;
  orient: DefOrientation;
  numX: number;
  numY: number;
  stepX: number;
  stepY: number;
  bbox: BBox;
}

export interface SceneTrack {
  direction: 'X' | 'Y';
  offset: number;
  num: number;
  step: number;
  layers: string[];
}

export interface SceneGCellGrid {
  direction: 'X' | 'Y';
  offset: number;
  count: number;
  step: number;
}

export interface SceneBlockage {
  kind: 'LAYER' | 'PLACEMENT';
  layer?: string;
  component?: string;
  soft?: boolean;
  partial?: number;
  rects: BBox[];
  polygons: Array<Array<[number, number]>>;
  bbox: BBox;
}

export interface SceneRegion {
  name: string;
  regionType: 'FENCE' | 'GUIDE';
  rects: BBox[];
  bbox: BBox;
}

export interface SceneNet {
  name: string;
  useType: string;
  connections: DefNetConnection[];
}

export type SceneHitItem =
  | {
      kind: 'macro';
      id: number;
      name: string;
      macroName: string;
      bbox: BBox;
      placementIndex: number;
    }
  | {
      kind: 'lefPin';
      name: string;
      macroName: string;
      layerKey: string;
      direction: string;
      useType: string;
      bbox: BBox;
    }
  | {
      kind: 'lefObs';
      macroName: string;
      layerKey: string;
      bbox: BBox;
    }
  | {
      kind: 'component';
      id: number;
      name: string;
      macroName: string;
      bbox: BBox;
      componentIndex: number;
    }
  | {
      kind: 'defPin';
      name: string;
      netName: string;
      direction: string;
      useType: string;
      layerKey?: string;
      bbox: BBox;
      pinIndex: number;
    }
  | {
      kind: 'segment';
      netName: string;
      layerKey: string;
      isSpecial: boolean;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      bbox: BBox;
      segmentIndex: number;
    }
  | {
      kind: 'routeRect';
      netName: string;
      layerKey: string;
      isSpecial: boolean;
      bbox: BBox;
      rectIndex: number;
    }
  | {
      kind: 'via';
      viaName: string;
      netName: string;
      layerKey: string;
      isSpecial: boolean;
      bbox: BBox;
      rectIndex: number;
    }
  | {
      kind: 'blockage';
      blockageKind: 'LAYER' | 'PLACEMENT';
      layer?: string;
      bbox: BBox;
      blockageIndex: number;
    }
  | {
      kind: 'region';
      name: string;
      regionType: 'FENCE' | 'GUIDE';
      bbox: BBox;
      regionIndex: number;
    };

export type SnapCandidateKind = 'vertex' | 'pinCenter' | 'componentBox' | 'edgeSegment';

export interface SnapCandidate {
  kind: SnapCandidateKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  bbox?: BBox;
  label?: string;
}

export interface RenderScene {
  readonly mode: ViewMode;
  readonly dbuPerMicron: number;
  readonly designName: string;
  readonly bounds: BBox;
  readonly dieAreaPoints: ReadonlyArray<readonly [number, number]>;
  readonly dieBBox: BBox | null;
  readonly macroPlacements: readonly SceneMacroPlacement[];
  readonly components: readonly SceneComponent[];
  readonly componentByName: ReadonlyMap<string, SceneComponent>;
  readonly missingMacroCount: number;
  readonly unplacedComponentCount: number;
  readonly defPins: readonly SceneDefPin[];
  readonly defPinsByNet: ReadonlyMap<string, readonly SceneDefPin[]>;
  readonly rows: readonly SceneRow[];
  readonly tracks: readonly SceneTrack[];
  readonly gCellGrids: readonly SceneGCellGrid[];
  readonly blockages: readonly SceneBlockage[];
  readonly regions: readonly SceneRegion[];
  readonly segments: readonly SceneSegment[];
  readonly routeRects: readonly SceneRect[];
  readonly viaRects: readonly SceneRect[];
  readonly specialPolygons: readonly ScenePolygon[];
  readonly nets: ReadonlyMap<string, SceneNet>;
  readonly defaultLayerStyles: Readonly<Record<string, LayerStyle>>;
  readonly spatialGrid: FlatSpatialGrid<SceneHitItem>;
  readonly snapGrid: FlatSpatialGrid<SnapCandidate>;
}

export interface HitResult {
  kind: SceneHitItem['kind'];
  name: string;
  layer?: string;
  netName?: string;
  macroName?: string;
  bbox: BBox;
  item: SceneHitItem;
}

export interface SnapOptions {
  enabled: boolean;
  vertex: boolean;
  pinCenter: boolean;
  edge: boolean;
  ortho: boolean;
}

export type SnapKind = 'vertex' | 'pinCenter' | 'edge' | 'none';

export interface SnapResult {
  point: [number, number];
  snapped: boolean;
  kind: SnapKind;
  targetLabel?: string;
  snapTarget?: [number, number];
}

export interface RulerMetrics {
  dx: number;
  dy: number;
  euclidean: number;
  manhattan: number;
  angleDeg: number;
  area: number;
  perimeter: number;
  dxDbu: number;
  dyDbu: number;
  euclideanDbu: number;
}

export interface RenderOptions {
  layerStyles?: Readonly<Record<string, LayerStyle>>;
  preset?: TechPresetName;
  showGrid?: boolean;
  showRows?: boolean;
  showTracks?: boolean;
  showGCellGrid?: boolean;
  showDieArea?: boolean;
  showBlockages?: boolean;
  showRegions?: boolean;
  showComponents?: boolean;
  showPins?: boolean;
  showObs?: boolean;
  showRoutes?: boolean;
  showSpecialNets?: boolean;
  showVias?: boolean;
  showLabels?: boolean;
  showComponentLabels?: boolean;
  showPinLabels?: boolean;
  showFlightlines?: boolean;
  showDrc?: boolean;
  showMeasurements?: boolean;
  backgroundColor?: string;
  selectedComponents?: ReadonlySet<string> | readonly string[];
  selectedNets?: ReadonlySet<string> | readonly string[];
  selectedPins?: ReadonlySet<string> | readonly string[];
  selectedMacros?: ReadonlySet<string> | readonly string[];
  measurements?: readonly Measurement[];
  activeMeasurement?: Measurement | null;
  drcViolations?: readonly DrcViolation[];
  selectedDrcId?: string | null;
  rubberBandBox?: BBox | null;
  hoverItem?: HitResult | null;
  activeSnap?: SnapResult | null;
}

export interface RendererStats {
  lastFrameMs: number;
  visiblePrimitives: number;
  zoom: number;
  lodTier: 1 | 2 | 3;
}

// SPDX-License-Identifier: MIT

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

// ============================================================================
// LEF & Technology Data Structures
// ============================================================================

export interface LefUnits {
  databaseMicrons: number;
  capacitancePicofarads?: number;
  resistanceOhms?: number;
  timeNanoseconds?: number;
  powerMilliwatts?: number;
  currentMilliamps?: number;
  voltageVolts?: number;
}

export type TechLayerType =
  | 'ROUTING'
  | 'CUT'
  | 'MASTERSLICE'
  | 'OVERLAP'
  | 'IMPLANT'
  | 'UNKNOWN';

export type LayerDirection = 'HORIZONTAL' | 'VERTICAL' | 'DIAG45' | 'DIAG135';

export interface TechSpacingRule {
  spacing: number;
  rangeMin?: number;
  rangeMax?: number;
  endOfLine?: number;
  within?: number;
  sameNet?: boolean;
}

export interface TechLayerRule {
  name: string;
  type: TechLayerType;
  direction?: LayerDirection;
  pitchX?: number;
  pitchY?: number;
  offsetX?: number;
  offsetY?: number;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  area?: number;
  spacing?: number;
  spacingRules: TechSpacingRule[];
  resistancePerSq?: number;
  capacitancePerSq?: number;
  edgeCapacitance?: number;
  thickness?: number;
  height?: number;
  cutSpacing?: number;
}

export interface LefSite {
  name: string;
  siteClass: string;
  symmetry: string[];
  sizeX: number;
  sizeY: number;
}

export interface LefRect {
  layer: string;
  xl: number;
  yl: number;
  xh: number;
  yh: number;
  mask?: number;
}

export interface LefPolygon {
  layer: string;
  points: Array<[number, number]>;
  isHole: boolean;
  mask?: number;
}

export interface LefPath {
  layer: string;
  width: number;
  points: Array<[number, number]>;
  mask?: number;
}

export interface LefViaDef {
  name: string;
  isDefault?: boolean;
  viaRule?: string;
  resistance?: number;
  rects: LefRect[];
  polygons: LefPolygon[];
}

export interface LefViaRuleLayer {
  name: string;
  direction?: LayerDirection;
  enclosure?: [number, number];
  overhang?: number;
  metalOverhang?: number;
  widthRange?: [number, number];
  rect?: [number, number, number, number];
  spacing?: [number, number];
}

export interface LefViaRule {
  name: string;
  isGenerate: boolean;
  isDefault?: boolean;
  layers: LefViaRuleLayer[];
}

export interface LefPort {
  classType?: string;
  rects: LefRect[];
  polygons: LefPolygon[];
  paths: LefPath[];
}

export interface LefPin {
  name: string;
  direction: string;
  useType: string;
  shape: string;
  ports: LefPort[];
}

export interface LefObstruction {
  rects: LefRect[];
  polygons: LefPolygon[];
}

export interface LefMacro {
  name: string;
  class: string;
  foreign: string;
  foreignOrigin?: [number, number];
  origin: [number, number];
  sizeX: number;
  sizeY: number;
  symmetry: string[];
  site: string;
  eeq?: string;
  pins: LefPin[];
  obs: LefObstruction[];
}

export interface LefData {
  version?: string;
  namesCaseSensitive?: boolean;
  busBitChars?: string;
  dividerChar?: string;
  units: LefUnits;
  manufacturingGrid?: number;
  sites: LefSite[];
  layers: TechLayerRule[];
  vias: LefViaDef[];
  viaRules: LefViaRule[];
  macros: LefMacro[];
}

// ============================================================================
// DEF 5.8 Data Structures
// ============================================================================

export type DefOrientation = 'N' | 'S' | 'E' | 'W' | 'FN' | 'FS' | 'FE' | 'FW';

export type DefPlacementType = 'PLACED' | 'FIXED' | 'COVER' | 'UNPLACED';

export interface DefPlacement {
  placementType: DefPlacementType;
  x: number;
  y: number;
  orientation: DefOrientation;
}

export interface DefHalo {
  left: number;
  bottom: number;
  right: number;
  top: number;
  soft?: boolean;
}

export interface DefRoutingHalo {
  haloDist: number;
  minLayer: string;
  maxLayer: string;
}

export interface DefComponent {
  name: string;
  macroName: string;
  placement?: DefPlacement;
  halo?: DefHalo;
  /** Legacy 4-value halo tuple compatibility from upstream */
  routingHalo?: [number, number, number, number];
  routingHaloRule?: DefRoutingHalo;
  source?: string;
  weight?: number;
  eeq?: string;
  region?: string;
  generate?: string;
  foreign?: { name: string; x: number; y: number; orient: DefOrientation };
  maskShift?: number[];
  power?: number;
  ground?: string;
  properties: Array<[string, string]>;
}

export interface DefRect {
  layer: string;
  xl: number;
  yl: number;
  xh: number;
  yh: number;
  mask?: number;
}

export interface DefPolygon {
  layer?: string;
  points: Array<[number, number]>;
  mask?: number;
}

export interface DefPinPort {
  placement?: DefPlacement;
  rects: DefRect[];
  polygons: DefPolygon[];
}

export interface DefPin {
  name: string;
  net: string;
  useType: string;
  status: string;
  direction: string;
  orient: DefOrientation;
  x: number;
  y: number;
  special?: boolean;
  rects: DefRect[];
  polygons: DefPolygon[];
  ports: DefPinPort[];
}

export interface DefRoutingPoint {
  x: number;
  y: number;
  ext?: number;
}

export interface DefRouteVia {
  viaName: string;
  x: number;
  y: number;
  orient?: DefOrientation;
  mask?: number;
  numX?: number;
  numY?: number;
  stepX?: number;
  stepY?: number;
}

export interface DefRouteRect {
  xl: number;
  yl: number;
  xh: number;
  yh: number;
  mask?: number;
}

export interface DefRoute {
  layer: string;
  width: number;
  routingType: string; // ROUTED, FIXED, COVER, SHIELD, NOSHIELD, NEW
  shape?: string; // STRIPE, FOLLOWPIN, RING, PADRING, BLOCKRING, IOWIRE, COREWIRE
  taper?: boolean;
  taperRule?: string;
  points: DefRoutingPoint[];
  vias: DefRouteVia[];
  rects: DefRouteRect[];
  mask?: number;
  style?: number;
}

export interface DefNetConnection {
  instance: string;
  pin: string;
  isPin: boolean;
  synthesized?: boolean;
  mustJoin?: boolean;
}

export interface DefNet {
  name: string;
  connections: DefNetConnection[];
  pinCount: number;
  useType: string;
  weight?: number;
  source: string;
  pattern: string;
  shielded: boolean;
  shieldNets: string[];
  nonDefaultRule?: string;
  xtalk?: number;
  frequency?: number;
  originalNet?: string;
  fixedBump?: boolean;
  estCap?: number;
  properties: Array<[string, string]>;
  routes: DefRoute[];
}

export interface DefSpecialNet {
  name: string;
  connections: Array<[string, string]>;
  routes: DefRoute[];
  rects: DefRect[];
  polygons: DefPolygon[];
  useType?: string;
  weight?: number;
  voltage?: number;
  originalNet?: string;
  source?: string;
  pattern?: string;
  fixedBump?: boolean;
  properties: Array<[string, string]>;
}

export interface DefRow {
  name: string;
  siteName: string;
  x: number;
  y: number;
  orient: DefOrientation;
  numX: number;
  numY: number;
  stepX: number;
  stepY: number;
}

export interface DefTrack {
  direction: 'X' | 'Y';
  offset: number;
  num: number;
  step: number;
  layers: string[];
  mask?: number;
}

export interface DefGCellGrid {
  direction: 'X' | 'Y';
  offset: number;
  count: number;
  step: number;
}

export interface DefViaLayer {
  layerName: string;
  mask?: number;
  rects: DefRect[];
  polygons: DefPolygon[];
}

export interface DefVia {
  name: string;
  layers: DefViaLayer[];
  viaRule?: string;
  cutSize?: [number, number];
  cutSpacing?: [number, number];
  enclosure?: [number, number, number, number];
  rowCol?: [number, number];
  layerNames?: [string, string, string];
  origin?: [number, number];
  offset?: [number, number, number, number];
  pattern: string;
}

export interface DefBlockage {
  kind: 'LAYER' | 'PLACEMENT';
  layer?: string;
  component?: string;
  soft?: boolean;
  partial?: number;
  spacing?: number;
  designRuleWidth?: number;
  rects: Array<[number, number, number, number]>;
  polygons: Array<Array<[number, number]>>;
}

export interface DefRegion {
  name: string;
  regionType: 'FENCE' | 'GUIDE';
  rects: Array<[number, number, number, number]>;
}

export interface DefGroup {
  name: string;
  patterns: string[];
  region?: string;
}

export interface DefNonDefaultRuleLayer {
  name: string;
  width: number;
  spacing?: number;
  wireExt?: number;
}

export interface DefNonDefaultRule {
  name: string;
  hardSpacing?: boolean;
  layers: DefNonDefaultRuleLayer[];
  vias: string[];
}

export interface DefData {
  version?: string;
  designName: string;
  dividerChar: string;
  busBitChars: string;
  unitsPerMicron: number;
  dieAreaPoints: Array<[number, number]>;
  rows: DefRow[];
  tracks: DefTrack[];
  gCellGrids: DefGCellGrid[];
  vias: DefVia[];
  nonDefaultRules: DefNonDefaultRule[];
  regions: DefRegion[];
  components: DefComponent[];
  pins: DefPin[];
  blockages: DefBlockage[];
  specialNets: DefSpecialNet[];
  nets: DefNet[];
  groups: DefGroup[];
}

// ============================================================================
// Layer Styling, Technology, DRC, Measurement, Export & App State Types
// ============================================================================

export type LayerPurpose = 'PIN' | 'OBS' | 'ROUTE' | 'VIA' | 'SPECIAL';
export type LayerFillMode = 'solid' | 'hatched' | 'outline';
export type TechPresetName = 'auto' | 'sky130' | 'asap7' | 'freepdk45';

export interface LayerStyle {
  key: string;
  baseLayer: string;
  purpose: LayerPurpose;
  color: string;
  opacity: number;
  visible: boolean;
  fillMode: LayerFillMode;
  zOrder: number;
  gdsLayer?: number;
  gdsDatatype?: number;
}

export interface TechData {
  name: string;
  sourceFile?: string;
  manufacturingGrid?: number;
  dbuPerMicron: number;
  layers: Record<string, TechLayerRule>;
  layerStyles: Record<string, LayerStyle>;
  sites: LefSite[];
}

export type DrcRuleType =
  | 'MIN_WIDTH'
  | 'MIN_SPACING'
  | 'SHORT'
  | 'MIN_AREA'
  | 'COMPONENT_OVERLAP'
  | 'OUT_OF_DIE'
  | 'MISSING_MACRO'
  | 'UNPLACED_COMPONENT'
  | 'OFF_GRID'
  | 'EXTERNAL';

export type DrcSeverity = 'error' | 'warning';

export interface DrcViolation {
  id: string;
  rule: DrcRuleType;
  severity: DrcSeverity;
  layer?: string;
  message: string;
  bbox: BBox;
  measured?: number;
  required?: number;
  objects: string[];
}

export interface Measurement {
  id: string;
  kind: 'ruler' | 'area';
  start: [number, number];
  end: [number, number];
  visible: boolean;
  label?: string;
}

export interface VoltageConfig {
  powerPins: Record<string, number>;
  groundPins: Record<string, number>;
  selectedRelatedPower: string;
  selectedRelatedGround: string;
  nomVoltage: number;
  libName: string;
  pinRelatedPower: Record<string, string>;
  pinRelatedGround: Record<string, string>;
  pinIsAnalog: Record<string, boolean>;
  pinIsPad: Record<string, boolean>;
  selectedPins: string[];
  pinFilter: string;
}

export interface PinCsvRecord {
  name: string;
  direction: string;
  type: string;
  width: number;
}

export interface MacroCsvRecord {
  macroName: string;
  class: string;
  size: string;
  pins: number;
  area: number;
  pinlist: string;
}

export interface LoadedLefFile {
  id: string;
  name: string;
  hash: string;
  byteSize: number;
  data: LefData;
}

export interface LoadedDefFile {
  name: string;
  hash: string;
  byteSize: number;
  data: DefData;
}

export type ViewerTool = 'select' | 'zoom-box' | 'ruler' | 'area';
export type ViewMode = 'lef' | 'def';

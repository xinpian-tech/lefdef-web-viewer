// SPDX-License-Identifier: MIT

import {
  cleanPinName,
  compressBusGroup,
  extractBusInfo,
  groupPinsByBus,
  isPowerPin,
  selectDefaultGroundPin,
  selectDefaultPowerPin,
  sortPinsByType,
  type LefData,
  type LefPin,
  type VoltageConfig,
} from '@lefdef/core';

/**
 * Initialize a Liberty `VoltageConfig` from LEF macros using upstream defaults
 * (`nomVoltage: 0.8`, power pins `0.8`, ground pins `0.0`, smart VDD/VSS selection).
 */
export function initializeVoltageConfig(
  lef: LefData,
  libName = 'lef_cells',
): VoltageConfig {
  const powerSet = new Set<string>();
  const groundSet = new Set<string>();
  const allPins: LefPin[] = [];

  for (const macro of lef.macros) {
    for (const pin of macro.pins) {
      allPins.push(pin);
      const cleanName = cleanPinName(pin.name);
      if (pin.useType === 'POWER') {
        powerSet.add(cleanName);
      } else if (pin.useType === 'GROUND') {
        groundSet.add(cleanName);
      }
    }
  }

  const sortedPowerNames = Array.from(powerSet).sort();
  const sortedGroundNames = Array.from(groundSet).sort();

  const powerPins: Record<string, number> = {};
  for (const name of sortedPowerNames) {
    powerPins[name] = 0.8;
  }

  const groundPins: Record<string, number> = {};
  for (const name of sortedGroundNames) {
    groundPins[name] = 0.0;
  }

  const selectedRelatedPower = selectDefaultPowerPin(sortedPowerNames) ?? '';
  const selectedRelatedGround = selectDefaultGroundPin(sortedGroundNames) ?? '';

  const sortedPins = sortPinsByType(allPins);
  const groups = groupPinsByBus(sortedPins);
  const selectedPinSet = new Set<string>();
  for (const group of groups) {
    selectedPinSet.add(compressBusGroup(group).name);
  }

  return {
    powerPins,
    groundPins,
    selectedRelatedPower,
    selectedRelatedGround,
    nomVoltage: 0.8,
    libName,
    pinRelatedPower: {},
    pinRelatedGround: {},
    pinIsAnalog: {},
    pinIsPad: {},
    selectedPins: Array.from(selectedPinSet),
    pinFilter: '',
  };
}

function collectBusWidths(lef: LefData): number[] {
  const widths = new Set<number>();
  for (const macro of lef.macros) {
    const groups = groupPinsByBus(macro.pins);
    for (const group of groups) {
      if (group.length > 1) {
        const indices = group
          .map((pin) => extractBusInfo(cleanPinName(pin.name))?.index)
          .filter((idx): idx is number => idx !== undefined)
          .sort((a, b) => a - b);
        if (indices.length > 0) {
          widths.add(indices[indices.length - 1] - indices[0] + 1);
        }
      }
    }
  }
  return Array.from(widths).sort((a, b) => a - b);
}

function getBusTypeName(width: number): string {
  return `DATA${width}B`;
}

function collectUsedPgPins(
  pins: readonly LefPin[],
  config: VoltageConfig,
): Set<string> {
  const usedPgPins = new Set<string>();
  const existingPins = new Set(pins.map((p) => cleanPinName(p.name)));

  for (const pin of pins) {
    if (isPowerPin(pin)) continue;
    const cleanName = cleanPinName(pin.name);

    const relatedPower =
      config.pinRelatedPower[cleanName] ??
      config.pinRelatedPower[pin.name] ??
      (config.selectedRelatedPower || undefined);
    const relatedGround =
      config.pinRelatedGround[cleanName] ??
      config.pinRelatedGround[pin.name] ??
      (config.selectedRelatedGround || undefined);

    if (relatedPower && existingPins.has(relatedPower)) {
      usedPgPins.add(relatedPower);
    }
    if (relatedGround && existingPins.has(relatedGround)) {
      usedPgPins.add(relatedGround);
    }
  }

  return usedPgPins;
}

function generateLibPinDefinition(
  pinGroup: readonly LefPin[],
  config: VoltageConfig,
  treatPowerAsSignal: boolean,
  usedPgPins: ReadonlySet<string>,
  existingPins: ReadonlySet<string>,
): string {
  if (pinGroup.length === 1) {
    const pin = pinGroup[0];
    const cleanName = cleanPinName(pin.name);

    if (isPowerPin(pin) && !treatPowerAsSignal && usedPgPins.has(cleanName)) {
      const pgType = pin.useType === 'GROUND' ? 'primary_ground' : 'primary_power';
      return (
        `   pg_pin(${cleanName})  {\n` +
        `           voltage_name : ${cleanName} ;\n` +
        `           pg_type : ${pgType} ;\n` +
        `   }\n`
      );
    }

    if (isPowerPin(pin) && (treatPowerAsSignal || !usedPgPins.has(cleanName))) {
      return (
        `   pin(${cleanName})  {\n` +
        `           direction : inout;\n` +
        `           capacitance : 0.02;\n` +
        `   }\n`
      );
    }

    const direction = pin.direction.toLowerCase();
    const relatedPower =
      config.pinRelatedPower[cleanName] ??
      config.pinRelatedPower[pin.name] ??
      (config.selectedRelatedPower || undefined);
    const relatedGround =
      config.pinRelatedGround[cleanName] ??
      config.pinRelatedGround[pin.name] ??
      (config.selectedRelatedGround || undefined);

    let out =
      `   pin(${cleanName})  {\n` +
      `           direction : ${direction};\n` +
      `           capacitance : 0.02;\n`;

    if (relatedPower && existingPins.has(relatedPower)) {
      out += `           related_power_pin : ${relatedPower} ;\n`;
    }
    if (relatedGround && existingPins.has(relatedGround)) {
      out += `           related_ground_pin  : ${relatedGround} ;\n`;
    }
    if (config.pinIsAnalog[pin.name] ?? config.pinIsAnalog[cleanName] ?? false) {
      out += `           is_analog : true ;\n`;
    }
    if (config.pinIsPad[pin.name] ?? config.pinIsPad[cleanName] ?? false) {
      out += `           is_pad : true ;\n`;
    }
    out += `   }\n`;
    return out;
  }

  // Bus pin group
  const record = compressBusGroup(pinGroup);
  const isPowerGroup = pinGroup.some((p) => isPowerPin(p));

  if (isPowerGroup && !treatPowerAsSignal) {
    const anyUsed = pinGroup.some((p) => usedPgPins.has(cleanPinName(p.name)));
    let out = '';
    if (anyUsed) {
      for (const pin of pinGroup) {
        const cleanName = cleanPinName(pin.name);
        const pgType = pin.useType === 'GROUND' ? 'primary_ground' : 'primary_power';
        out +=
          `   pg_pin(${cleanName})  {\n` +
          `           voltage_name : ${cleanName} ;\n` +
          `           pg_type : ${pgType} ;\n` +
          `   }\n`;
      }
    } else {
      for (const pin of pinGroup) {
        const cleanName = cleanPinName(pin.name);
        out +=
          `   pin(${cleanName})  {\n` +
          `           direction : inout;\n` +
          `           capacitance : 0.02;\n` +
          `   }\n`;
      }
    }
    return out;
  }

  if (isPowerGroup && treatPowerAsSignal) {
    let out = '';
    for (const pin of pinGroup) {
      const cleanName = cleanPinName(pin.name);
      out +=
        `   pin(${cleanName})  {\n` +
        `           direction : inout;\n` +
        `           capacitance : 0.02;\n` +
        `   }\n`;
    }
    return out;
  }

  // Regular signal bus
  const direction = record.direction.toLowerCase();
  const busType = getBusTypeName(record.width);
  const bracketStart = record.name.lastIndexOf('[');
  const baseName = bracketStart >= 0 ? record.name.slice(0, bracketStart) : record.name;

  const relatedPower =
    config.pinRelatedPower[baseName] ??
    config.pinRelatedPower[record.name] ??
    (config.selectedRelatedPower || undefined);
  const relatedGround =
    config.pinRelatedGround[baseName] ??
    config.pinRelatedGround[record.name] ??
    (config.selectedRelatedGround || undefined);

  let out = `   bus(${baseName}) {\n        bus_type       : "${busType}";\n`;
  if (relatedPower && existingPins.has(relatedPower)) {
    out += `        related_power_pin : ${relatedPower} ;\n`;
  }
  if (relatedGround && existingPins.has(relatedGround)) {
    out += `        related_ground_pin  : ${relatedGround} ;\n`;
  }
  out += '\n';

  const isAnalog =
    config.pinIsAnalog[record.name] ?? config.pinIsAnalog[baseName] ?? false;
  const isPad = config.pinIsPad[record.name] ?? config.pinIsPad[baseName] ?? false;

  for (let i = 0; i < record.width; i++) {
    out +=
      `        pin (${baseName}[${i}]) {\n` +
      `        direction      : ${direction};\n` +
      `        capacitance    : 0.02;\n`;
    if (isAnalog) {
      out += `        is_analog : true ;\n`;
    }
    if (isPad) {
      out += `        is_pad : true ;\n`;
    }
    out += `        }\n\n`;
  }

  out += `} /* end of bus ${baseName} */\n`;
  return out;
}

/**
 * Export all LEF macros to a Synopsys Liberty (`.lib`) stub file matching upstream `export.rs`.
 */
export function exportLibertyStub(lef: LefData, config: VoltageConfig): string {
  const lines: string[] = [
    `library (${config.libName})  {`,
    '',
    '/* General Library Attributes */',
    '',
    '  technology (cmos) ;',
    '  delay_model      : table_lookup;',
    '  bus_naming_style : "%s[%d]";',
    '  simulation  : true;',
    '',
    '',
    '/* Unit Definition */',
    '',
    '  time_unit               : "1ns";',
    '  voltage_unit            : "1V";',
    '  current_unit            : "1mA";',
    '  capacitive_load_unit (1,pf);',
    '  pulling_resistance_unit : "1kohm";',
    '',
    '/* Added for DesignPower (Power Estimation). */',
    '  leakage_power_unit : 1pW;',
    '  default_cell_leakage_power : 1;',
    '',
    'slew_lower_threshold_pct_rise :  10 ;',
    'slew_upper_threshold_pct_rise :  90 ;',
    'input_threshold_pct_fall      :  50 ;',
    'output_threshold_pct_fall     :  50 ;',
    'input_threshold_pct_rise      :  50 ;',
    'output_threshold_pct_rise     :  50 ;',
    'slew_lower_threshold_pct_fall :  10 ;',
    'slew_upper_threshold_pct_fall :  90 ;',
    'slew_derate_from_library      :  1.0 ;',
    '',
    '',
    '/****************************/',
    '/** user supplied nominals **/',
    '/****************************/',
    '',
    `nom_voltage     : ${config.nomVoltage.toFixed(3)};`,
    'nom_temperature : 25.000;',
    'nom_process     : 1.000;',
    '',
    'operating_conditions("typical"){',
    'process :   1.0',
    'temperature :  25',
    `voltage :      ${config.nomVoltage.toFixed(2)}`,
    'tree_type : "balanced_tree"',
    '}',
    '',
    'default_operating_conditions  : typical',
    '',
    '',
    '/****************************/',
    '/** user supplied defaults **/',
    '/****************************/',
    '',
    'default_inout_pin_cap           :       0.0100;',
    'default_input_pin_cap           :       0.0100;',
    'default_output_pin_cap          :       0.0000;',
    'default_fanout_load             :       1.0000;',
    '',
    '',
  ];

  const busWidths = collectBusWidths(lef).filter((w) => w > 1);
  if (busWidths.length > 0) {
    lines.push('/* Type declarations */');
    lines.push('');
    for (const width of busWidths) {
      lines.push(`  type (${getBusTypeName(width)})  {`);
      lines.push('    base_type : array;');
      lines.push('    data_type : bit;');
      lines.push(`    bit_width : ${width};`);
      lines.push(`    bit_from  : ${width - 1};`);
      lines.push('    bit_to    : 0;');
      lines.push('    downto    : true;');
      lines.push('  }');
      lines.push('');
    }
    lines.push('');
  }

  lines.push('/* **************************** */');
  lines.push('/* ****  Cell Description  **** */');
  lines.push('/* **************************** */');

  for (const [powerPin, voltage] of Object.entries(config.powerPins)) {
    lines.push(`    voltage_map(${powerPin}, ${voltage});`);
  }
  for (const [groundPin, voltage] of Object.entries(config.groundPins)) {
    lines.push(`    voltage_map(${groundPin}, ${voltage});`);
  }
  lines.push('');

  for (const macro of lef.macros) {
    lines.push(`cell (${macro.name})  {`);
    lines.push('');
    lines.push('   area            : 100;');
    lines.push('   dont_touch      : true;');
    lines.push('   dont_use        : true;');
    lines.push('   map_only        : true;');

    const hasPadPin = macro.pins.some(
      (pin) =>
        config.pinIsPad[pin.name] ??
        config.pinIsPad[cleanPinName(pin.name)] ??
        false,
    );
    if (hasPadPin) {
      lines.push('   pad_cell        : true;');
    }
    lines.push('');

    const sortedPins = sortPinsByType(macro.pins);
    const treatPowerAsSignal =
      sortedPins.length > 0 && sortedPins.every((p) => isPowerPin(p));
    const usedPgPins = collectUsedPgPins(sortedPins, config);
    const existingPins = new Set(sortedPins.map((p) => cleanPinName(p.name)));
    const groups = groupPinsByBus(sortedPins);

    let cellBody = '';
    for (const group of groups) {
      cellBody += generateLibPinDefinition(
        group,
        config,
        treatPowerAsSignal,
        usedPgPins,
        existingPins,
      );
    }
    if (cellBody.length > 0) {
      lines.push(cellBody.endsWith('\n') ? cellBody.slice(0, -1) : cellBody);
    }
    lines.push(`}  /* end of cell ${macro.name} */`);
    lines.push('');
  }

  lines.push('}  /* end of library */');
  lines.push('');

  return lines.join('\n');
}

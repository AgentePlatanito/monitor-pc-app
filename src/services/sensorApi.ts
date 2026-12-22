import type { DashboardData } from '../types/dashboard';

export interface SensorNode {
  id: number;
  Text: string;
  Value: string;
  Max?: string; // e.g. "4386.5 MHz", "109.8 W"
  SensorId?: string;
  HardwareId?: string;
  Type?: string;
  Children: SensorNode[];
}

export async function fetchSensorTree(): Promise<SensorNode> {
  const response = await fetch(import.meta.env.VITE_SENSOR_API_URL);
  if (!response.ok) {
    throw new Error(`Sensor API responded with status ${response.status}`);
  }
  return (await response.json()) as SensorNode;
}

function findSensorNode(node: SensorNode, sensorId: string): SensorNode | null {
  if (node.SensorId === sensorId) {
    return node;
  }
  for (const child of node.Children) {
    const found = findSensorNode(child, sensorId);
    if (found) {
      return found;
    }
  }
  return null;
}

function findHardwareNode(node: SensorNode, hardwareId: string): SensorNode | null {
  if (node.HardwareId === hardwareId) {
    return node;
  }
  for (const child of node.Children) {
    const found = findHardwareNode(child, hardwareId);
    if (found) {
      return found;
    }
  }
  return null;
}

export function findHardwareName(tree: SensorNode, hardwareId: string): string {
  const node = findHardwareNode(tree, hardwareId);
  if (!node) {
    throw new Error(`HardwareId not found in tree: ${hardwareId}`);
  }
  return node.Text;
}

export function findSensorValue(tree: SensorNode, sensorId: string): number {
  const node = findSensorNode(tree, sensorId);
  if (!node) {
    throw new Error(`SensorId not found in tree: ${sensorId}`);
  }
  const numericMatch = node.Value.match(/-?\d+(\.\d+)?/);
  if (!numericMatch) {
    throw new Error(`SensorId value is not numeric: ${sensorId} (${node.Value})`);
  }
  return parseFloat(numericMatch[0]);
}

/**
 * Max observed by LHM since it started (not a hardware limit). Returns 0 when
 * the node has no Max or it is not numeric, so the bar's floor takes over.
 */
export function findSensorMax(tree: SensorNode, sensorId: string): number {
  const node = findSensorNode(tree, sensorId);
  if (!node) {
    throw new Error(`SensorId not found in tree: ${sensorId}`);
  }
  const numericMatch = node.Max?.match(/-?\d+(\.\d+)?/);
  return numericMatch ? parseFloat(numericMatch[0]) : 0;
}

// LibreHardwareMonitor formats throughput with binary multiples (1 KB = 1024 B).
const THROUGHPUT_UNIT_FACTOR = 1024;

const THROUGHPUT_MULTIPLIERS: Record<string, number> = {
  B: 1,
  KB: THROUGHPUT_UNIT_FACTOR,
  MB: THROUGHPUT_UNIT_FACTOR ** 2,
  GB: THROUGHPUT_UNIT_FACTOR ** 3,
};

const BYTES_PER_MB = THROUGHPUT_MULTIPLIERS.MB;

// Data sensors (disk space, NIC totals) share the throughput unit factor.
const GIGABYTE_MULTIPLIERS: Record<string, number> = {
  MB: 1 / THROUGHPUT_UNIT_FACTOR,
  GB: 1,
  TB: THROUGHPUT_UNIT_FACTOR,
};

export function findSensorGigabytes(tree: SensorNode, sensorId: string): number {
  const node = findSensorNode(tree, sensorId);
  if (!node) {
    throw new Error(`SensorId not found in tree: ${sensorId}`);
  }
  const match = node.Value.match(/(-?\d+(?:\.\d+)?)\s*([MGT]B)\b/i);
  const multiplier = match ? GIGABYTE_MULTIPLIERS[match[2].toUpperCase()] : undefined;
  if (!match || multiplier === undefined) {
    throw new Error(`SensorId data unit not recognized: ${sensorId} (${node.Value})`);
  }
  return parseFloat(match[1]) * multiplier;
}

export function findSensorBytesPerSecond(tree: SensorNode, sensorId: string): number {
  const node = findSensorNode(tree, sensorId);
  if (!node) {
    throw new Error(`SensorId not found in tree: ${sensorId}`);
  }
  const match = node.Value.match(/(-?\d+(?:\.\d+)?)\s*([KMG]?B)\/s/i);
  const multiplier = match ? THROUGHPUT_MULTIPLIERS[match[2].toUpperCase()] : undefined;
  if (!match || multiplier === undefined) {
    throw new Error(`SensorId throughput unit not recognized: ${sensorId} (${node.Value})`);
  }
  return parseFloat(match[1]) * multiplier;
}

// "SYS FAN 2" is the motherboard header label for /lpc/nct6798d/0/fan/2;
// LibreHardwareMonitor reports it under the generic Text "Fan #3", so the
// friendly label isn't present anywhere in the sensor tree and stays static.
const FAN_LABEL = 'SYS FAN 2';

// Network speeds are shown in megabits per second (decimal, like Task Manager).
function bytesPerSecondToMbps(bytesPerSecond: number): number {
  return (bytesPerSecond * 8) / 1e6;
}

export function parseSensorTree(tree: SensorNode): DashboardData {
  const ramUsedGB = findSensorValue(tree, '/ram/data/0');
  const ramAvailableGB = findSensorValue(tree, '/ram/data/1');
  // Literal HardwareId from LHM, with %7B / %7D kept encoded.
  const nicId = import.meta.env.VITE_NETWORK_NIC_ID;
  const diskTotalGB = findSensorGigabytes(tree, '/nvme/1/data/32');
  const diskFreeGB = findSensorGigabytes(tree, '/nvme/1/data/31');

  return {
    cpu: {
      usagePercent: findSensorValue(tree, '/intelcpu/0/load/0'),
      temperatureC: findSensorValue(tree, '/intelcpu/0/temperature/8'),
      clockMHz: findSensorValue(tree, '/intelcpu/0/clock/1'),
      clockMaxMHz: findSensorMax(tree, '/intelcpu/0/clock/1'),
    },
    gpu: {
      usagePercent: findSensorValue(tree, '/gpu-amd/0/load/0'),
      temperatureC: findSensorValue(tree, '/gpu-amd/0/temperature/0'),
      vramUsedMB: findSensorValue(tree, '/gpu-amd/0/smalldata/0'),
      vramTotalMB: findSensorValue(tree, '/gpu-amd/0/smalldata/2'),
      fanRpm: findSensorValue(tree, '/gpu-amd/0/fan/0'),
    },
    ram: {
      usedGB: ramUsedGB,
      availableGB: ramAvailableGB,
      totalGB: ramUsedGB + ramAvailableGB,
    },
    storage: {
      driveName: findHardwareName(tree, '/nvme/1'),
      temperatureC: findSensorValue(tree, '/nvme/1/temperature/0'),
      usedGB: diskTotalGB - diskFreeGB,
      totalGB: diskTotalGB,
      readRateMBs: findSensorBytesPerSecond(tree, '/nvme/1/throughput/54') / BYTES_PER_MB,
      writeRateMBs: findSensorBytesPerSecond(tree, '/nvme/1/throughput/55') / BYTES_PER_MB,
    },
    network: {
      nicName: findHardwareName(tree, nicId),
      downloadMbps: bytesPerSecondToMbps(findSensorBytesPerSecond(tree, `${nicId}/throughput/8`)),
      uploadMbps: bytesPerSecondToMbps(findSensorBytesPerSecond(tree, `${nicId}/throughput/7`)),
      totalTransferredGB:
        findSensorGigabytes(tree, `${nicId}/data/3`) + findSensorGigabytes(tree, `${nicId}/data/2`),
    },
    powerCool: {
      cpuPowerW: findSensorValue(tree, '/intelcpu/0/power/0'),
      cpuPowerMaxW: findSensorMax(tree, '/intelcpu/0/power/0'),
      gpuPowerW: findSensorValue(tree, '/gpu-amd/0/power/3'),
      gpuPowerMaxW: findSensorMax(tree, '/gpu-amd/0/power/3'),
      fanLabel: FAN_LABEL,
      fanRpm: findSensorValue(tree, '/lpc/nct6798d/0/fan/2'),
    },
  };
}

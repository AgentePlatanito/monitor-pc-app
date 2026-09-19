import type { DashboardData } from '../types/dashboard';

export interface SensorNode {
  id: number;
  Text: string;
  Value: string;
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

// "SYS FAN 2" is the motherboard header label for /lpc/nct6798d/0/fan/2;
// LibreHardwareMonitor reports it under the generic Text "Fan #3", so the
// friendly label isn't present anywhere in the sensor tree and stays static.
const FAN_LABEL = 'SYS FAN 2';

export function parseSensorTree(tree: SensorNode): DashboardData {
  const ramUsedGB = findSensorValue(tree, '/ram/data/0');
  const ramAvailableGB = findSensorValue(tree, '/ram/data/1');

  return {
    cpu: {
      usagePercent: findSensorValue(tree, '/intelcpu/0/load/0'),
      temperatureC: findSensorValue(tree, '/intelcpu/0/temperature/8'),
      clockMHz: findSensorValue(tree, '/intelcpu/0/clock/1'),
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
      totalGB: ramUsedGB + ramAvailableGB,
    },
    storage: {
      driveName: findHardwareName(tree, '/nvme/1'),
      temperatureC: findSensorValue(tree, '/nvme/1/temperature/0'),
      readRateKBs: findSensorValue(tree, '/nvme/1/throughput/54'),
      writeRateKBs: findSensorValue(tree, '/nvme/1/throughput/55'),
    },
    powerCool: {
      cpuPowerW: findSensorValue(tree, '/intelcpu/0/power/0'),
      gpuPowerW: findSensorValue(tree, '/gpu-amd/0/power/3'),
      fanLabel: FAN_LABEL,
      fanRpm: findSensorValue(tree, '/lpc/nct6798d/0/fan/2'),
    },
  };
}

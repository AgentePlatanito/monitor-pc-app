import type { DashboardData } from '../types/dashboard';

// Values below are taken 1:1 from resources/data.json (LibreHardwareMonitor
// web-server snapshot). Each field's SensorId is documented in
// src/types/dashboard.ts.
export const mockDashboardData: DashboardData = {
  cpu: {
    usagePercent: 10.9, // /intelcpu/0/load/0
    temperatureC: 41.0, // /intelcpu/0/temperature/8
    clockMHz: 4187.1, // /intelcpu/0/clock/1
  },
  gpu: {
    usagePercent: 4.0, // /gpu-amd/0/load/0
    temperatureC: 49.0, // /gpu-amd/0/temperature/0
    vramUsedMB: 4759.0, // /gpu-amd/0/smalldata/0
  },
  ram: {
    usedGB: 19.2, // /ram/data/0
    totalGB: 31.8, // /ram/data/0 (19.2) + /ram/data/1 (12.6)
  },
  storageNet: {
    storageTempC: 39.0, // /nvme/1/temperature/0
    downloadSpeedKBs: 0.4, // /nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/throughput/8
    uploadSpeedKBs: 0.3, // /nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/throughput/7
  },
  powerCool: {
    cpuPowerW: 37.7, // /intelcpu/0/power/0
    gpuPowerW: 32.0, // /gpu-amd/0/power/3
    fanLabel: 'SYS FAN 2',
    fanRpm: 1326, // /lpc/nct6798d/0/fan/2
  },
};

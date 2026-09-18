export interface CpuMetrics {
  usagePercent: number; // /intelcpu/0/load/0 "CPU Total"
  temperatureC: number; // /intelcpu/0/temperature/8 "CPU Package"
  clockMHz: number; // /intelcpu/0/clock/1 "CPU Core #1"
}

export interface GpuMetrics {
  usagePercent: number; // /gpu-amd/0/load/0 "GPU Core"
  temperatureC: number; // /gpu-amd/0/temperature/0 "GPU Core"
  vramUsedMB: number; // /gpu-amd/0/smalldata/0 "GPU Memory Used"
}

export interface RamMetrics {
  usedGB: number; // /ram/data/0 "Memory Used"
  totalGB: number; // usedGB + /ram/data/1 "Memory Available"
}

export interface StorageNetMetrics {
  storageTempC: number; // /nvme/1/temperature/0 "Composite Temperature"
  downloadSpeedKBs: number; // /nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/throughput/8 "Download Speed"
  uploadSpeedKBs: number; // /nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/throughput/7 "Upload Speed"
}

export interface PowerCoolMetrics {
  cpuPowerW: number; // /intelcpu/0/power/0 "CPU Package"
  gpuPowerW: number; // /gpu-amd/0/power/3 "GPU Package"
  fanLabel: string; // /lpc/nct6798d/0/fan/2 "Fan #3" (labeled "SYS FAN 2")
  fanRpm: number; // /lpc/nct6798d/0/fan/2 "Fan #3"
}

export interface DashboardData {
  cpu: CpuMetrics;
  gpu: GpuMetrics;
  ram: RamMetrics;
  storageNet: StorageNetMetrics;
  powerCool: PowerCoolMetrics;
}

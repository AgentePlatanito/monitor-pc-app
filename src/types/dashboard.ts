export interface CpuMetrics {
  usagePercent: number; // /intelcpu/0/load/0 "CPU Total"
  temperatureC: number; // /intelcpu/0/temperature/8 "CPU Package"
  clockMHz: number; // /intelcpu/0/clock/1 "CPU Core #1"
  clockMaxMHz: number; // Max of /intelcpu/0/clock/1, 0 if absent
}

export interface GpuMetrics {
  usagePercent: number; // /gpu-amd/0/load/0 "GPU Core"
  temperatureC: number; // /gpu-amd/0/temperature/0 "GPU Core"
  vramUsedMB: number; // /gpu-amd/0/smalldata/0 "GPU Memory Used"
  vramTotalMB: number; // /gpu-amd/0/smalldata/2 "GPU Memory Total"
  fanRpm: number; // /gpu-amd/0/fan/0 "GPU Fan"
}

export interface RamMetrics {
  usedGB: number; // /ram/data/0 "Memory Used"
  availableGB: number; // /ram/data/1 "Memory Available"
  totalGB: number; // usedGB + availableGB
}

export interface StorageMetrics {
  driveName: string; // /nvme/1 "Samsung SSD 980 500GB"
  temperatureC: number; // /nvme/1/temperature/0 "Composite Temperature"
  usedGB: number; // totalGB − /nvme/1/data/31 "Free Space"
  totalGB: number; // /nvme/1/data/32 "Total Space"
  readRateMBs: number; // /nvme/1/throughput/54 "Read Rate", normalized to MB/s
  writeRateMBs: number; // /nvme/1/throughput/55 "Write Rate", normalized to MB/s
}

export interface NetworkMetrics {
  nicName: string; // Text of the node whose HardwareId = VITE_NETWORK_NIC_ID, e.g. "Ethernet"
  downloadMbps: number; // {nic}/throughput/8 "Download Speed", bytes/s × 8 / 1e6
  uploadMbps: number; // {nic}/throughput/7 "Upload Speed", bytes/s × 8 / 1e6
  totalTransferredGB: number; // {nic}/data/3 "Data Downloaded" + {nic}/data/2 "Data Uploaded"
}

export interface PowerCoolMetrics {
  cpuPowerW: number; // /intelcpu/0/power/0 "CPU Package"
  cpuPowerMaxW: number; // Max of /intelcpu/0/power/0, 0 if absent
  gpuPowerW: number; // /gpu-amd/0/power/3 "GPU Package"
  gpuPowerMaxW: number; // Max of /gpu-amd/0/power/3, 0 if absent
  fanLabel: string; // /lpc/nct6798d/0/fan/2 "Fan #3" (labeled "SYS FAN 2")
  fanRpm: number; // /lpc/nct6798d/0/fan/2 "Fan #3"
}

export interface DashboardData {
  cpu: CpuMetrics;
  gpu: GpuMetrics;
  ram: RamMetrics;
  storage: StorageMetrics;
  network: NetworkMetrics;
  powerCool: PowerCoolMetrics;
}

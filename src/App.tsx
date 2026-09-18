import './App.css';
import CpuCard from './components/CpuCard';
import GpuCard from './components/GpuCard';
import RamCard from './components/RamCard';
import StorageNetCard from './components/StorageNetCard';
import PowerCoolCard from './components/PowerCoolCard';
import { mockDashboardData } from './mocks/sensorData';

function App() {
  return (
    <div className="dashboard">
      <CpuCard metrics={mockDashboardData.cpu} />
      <GpuCard metrics={mockDashboardData.gpu} />
      <RamCard metrics={mockDashboardData.ram} />
      <StorageNetCard metrics={mockDashboardData.storageNet} />
      <PowerCoolCard metrics={mockDashboardData.powerCool} />
    </div>
  );
}

export default App;

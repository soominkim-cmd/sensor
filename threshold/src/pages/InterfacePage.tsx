import { project } from '../config/project';
import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { InterfaceHeader } from '../components/interface/InterfaceHeader';
import { StationLightControl } from '../components/interface/StationLightControl';
import { NavigationTab } from '../components/NavigationTab';
import { hw } from '../store/hardwareStore';

/** Virtual Grasp Lab shell — shared header, experiment navigation and Station Light. */
export function InterfacePage() {
  useEffect(() => {
    hw.start();
    document.title = `Virtual Grasp Lab — ${project.name} ${project.model}`;
  }, []);
  return (
    <div className="iface">
      <a className="skip-link" href="#iface-main">
        Skip to experiment
      </a>
      <InterfaceHeader />
      <div className="iface__nav">
        <NavigationTab
          ariaLabel="Experiments"
          size="lg"
          items={[
            { to: '/interface/grasp', label: 'Grasp' },
            { to: '/interface/compression', label: 'Compression' },
            { to: '/interface/analysis', label: 'Analysis' },
          ]}
        />
      </div>
      <main id="iface-main" className="iface__main">
        <Outlet />
      </main>
      <StationLightControl />
    </div>
  );
}

import { useState, useCallback } from 'react';
import { ConfigProvider, theme } from 'antd';
import Viewport from './components/Viewport';
import SidePanel from './components/SidePanel';
import AppHeader from './components/AppHeader';

export default function App() {
  const [sceneStats, setSceneStats] = useState({
    fps: 0,
    triangles: 0,
    drawCalls: 0,
    cameraY: 0,
  });

  const [selection, setSelection] = useState(null);

  const handleStatsUpdate = useCallback((stats) => {
    setSceneStats(prev => ({ ...prev, ...stats }));
  }, []);

  const handleSelectionChange = useCallback((sel) => {
    setSelection(sel);
  }, []);

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#e0c097',
          borderRadius: 4,
        },
      }}
    >
      <div className="app-layout">
        <AppHeader />
        <div className="app-body">
          <Viewport
            onStatsUpdate={handleStatsUpdate}
            onSelectionChange={handleSelectionChange}
          />
          <SidePanel stats={sceneStats} selection={selection} />
        </div>
      </div>
    </ConfigProvider>
  );
}

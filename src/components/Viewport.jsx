import { useEffect, useRef } from 'react';
import SceneManager from '../three/SceneManager';

export default function Viewport({ onStatsUpdate, onSelectionChange }) {
  const canvasRef = useRef(null);
  const managerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const manager = new SceneManager(canvas);
    managerRef.current = manager;

    manager.onStatsUpdate = onStatsUpdate;

    if (manager.input) {
      manager.input.onSelectionChange = onSelectionChange;
    }

    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      manager.update();
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      manager.dispose();
      managerRef.current = null;
    };
  }, [onStatsUpdate, onSelectionChange]);

  return (
    <div className="viewport-container">
      <canvas ref={canvasRef} />
    </div>
  );
}

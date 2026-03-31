import { Divider, Tag } from 'antd';
import { AimOutlined } from '@ant-design/icons';

const StatRow = ({ label, value }) => (
  <div className="stats-row">
    <span className="label">{label}</span>
    <span className="value">{value}</span>
  </div>
);

const typeColors = {
  building: '#3366aa',
  unit: '#cc3333',
  mineral: '#d4a017',
  object: '#888888',
};

const mineralColors = {
  coal: '#555',
  iron: '#8b7d6b',
  copper: '#b87333',
  gold: '#ffd700',
};

function SelectionCard({ selection }) {
  if (!selection) {
    return (
      <div className="selection-empty">
        <AimOutlined style={{ fontSize: 20, opacity: 0.3 }} />
        <div>点击建筑、单位或矿产选中</div>
      </div>
    );
  }

  const isMineral = selection.type === 'mineral';

  return (
    <div className="selection-card" style={isMineral ? {
      borderColor: mineralColors[selection.mineralType] || '#d4a017',
    } : undefined}>
      <div className="selection-header">
        {isMineral && <span style={{ marginRight: 4 }}>{selection.icon}</span>}
        <span className="selection-name" style={isMineral ? {
          color: mineralColors[selection.mineralType] || '#ffcc44',
        } : undefined}>
          {selection.name}
        </span>
        <Tag color={typeColors[selection.type] || '#888'} style={{ marginLeft: 6 }}>
          {selection.type}
        </Tag>
      </div>
      <div className="selection-details">
        {isMineral && (
          <StatRow label="储量" value={`${selection.amount?.toLocaleString() || '?'} 单位`} />
        )}
        <StatRow label="X" value={selection.position.x} />
        <StatRow label="Y" value={selection.position.y} />
        <StatRow label="Z" value={selection.position.z} />
      </div>
    </div>
  );
}

export default function SidePanel({ stats = {}, selection }) {
  return (
    <div className="side-panel">
      <h3>小地图</h3>
      <div className="minimap-placeholder">2000 × 2000</div>

      <Divider style={{ borderColor: '#0f3460', margin: '8px 0' }} />

      <h3>选中目标</h3>
      <SelectionCard selection={selection} />

      <Divider style={{ borderColor: '#0f3460', margin: '8px 0' }} />

      <h3>场景信息</h3>
      <StatRow label="FPS" value={stats.fps ?? 0} />
      <StatRow label="三角面" value={(stats.triangles ?? 0).toLocaleString()} />
      <StatRow label="Draw Calls" value={stats.drawCalls ?? 0} />
      <StatRow label="相机高度" value={(stats.cameraY ?? 0).toFixed(1)} />
      {stats.loadingAssets && <StatRow label="加载模型" value={stats.loadingAssets} />}

      <Divider style={{ borderColor: '#0f3460', margin: '8px 0' }} />

      <h3>操作说明</h3>
      <div style={{ fontSize: 12, lineHeight: '20px', color: '#8899aa' }}>
        <div>↑↓←→ — 控制 Mike 移动</div>
        <div>⇧ Shift+方向键 — 奔跑</div>
        <div>🖱️ 左键拖拽 — 平移地图</div>
        <div>🔄 右键拖拽 — 旋转视角</div>
        <div>🔍 滚轮 — 缩放远近</div>
        <div>🎯 左键点击 — 选中建筑/矿产</div>
        <div>⎋ Esc — 取消选中</div>
      </div>

      <Divider style={{ borderColor: '#0f3460', margin: '8px 0' }} />

      <h3>矿产图例</h3>
      <div style={{ fontSize: 12, lineHeight: '22px' }}>
        <div><span style={{ color: '#555' }}>⬛</span> 煤矿 — 低海拔平原</div>
        <div><span style={{ color: '#8b7d6b' }}>🔩</span> 铁矿 — 中海拔丘陵</div>
        <div><span style={{ color: '#b87333' }}>🟠</span> 铜矿 — 草地到森林</div>
        <div><span style={{ color: '#ffd700' }}>🟡</span> 金矿 — 高海拔山区（稀有）</div>
      </div>
    </div>
  );
}

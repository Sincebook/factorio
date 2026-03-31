import { GlobalOutlined } from '@ant-design/icons';

export default function AppHeader() {
  return (
    <div className="app-header">
      <GlobalOutlined style={{ color: '#e0c097', marginRight: 8, fontSize: 18 }} />
      <span className="title">Warcraft III — Map Viewer</span>
    </div>
  );
}

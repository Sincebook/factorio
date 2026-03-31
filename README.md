# Warcraft III — Map Viewer

一个基于 **Three.js + React + Ant Design** 的 3D RTS/第三人称地图演示项目：包含 Lost Temple 风格地形、河流/水面、glTF 场景资产、可选中交互，以及可控制的主角 **Mike**（方向键移动）。

## 技术栈

- **React 19** + **Ant Design 5**：暗色 UI，右侧信息面板
- **Three.js**：WebGL 渲染、阴影、雾效、控制器、Raycaster
- **Vite 7**：开发/构建
- **simplex-noise**：地形细节/颜色扰动

## 主要特性

- **地图/地形**
  - 2000 × 2000 的大地图（Lost Temple 布局风格）
  - 河道/河岸过渡 + 全局水面（低洼区域会被水填充）
  - 体积雾（FogExp2）、环境光/半球光/太阳光 + 阴影
- **glTF 资产系统**
  - `src/asset/glTF/` 内的建筑、矿点、岩石/山体等模型加载
  - 大量重复物体使用 **InstancedMesh** 降低 Draw Calls
- **主角 Mike**
  - 加载 `Mike.gltf`（含动画：Idle/Walk/Run 等）
  - 方向键移动、Shift 奔跑、地形贴合
  - 默认视角为“PUBG-ish 第三人称”后上方跟随
- **交互**
  - 鼠标网格吸附光标
  - 左键点击可选中（建筑/矿点），Esc 取消
  - 选中信息、FPS/三角面/Draw Calls 在右侧展示
- **碰撞（轻量）**
  - Mike 与 **建筑**、**矿点** 做简单碰撞（2D 圆形推挤分离），避免穿模

## 环境要求

- **Node.js 24（推荐）**  
  项目在 Node 24 环境下验证过（你当前的开发过程也是以 Node 24 为主）。

## 快速开始

```bash
npm install
npm run dev
```

默认会启动 Vite 开发服务器。终端会输出访问地址（示例：`http://127.0.0.1:3004/`）。

## 操作说明

### Mike 控制

| 操作 | 说明 |
|------|------|
| ↑↓←→ | 控制 Mike 移动 |
| Shift + ↑↓←→ | 奔跑 |

### 镜头/交互

| 操作 | 说明 |
|------|------|
| 左键拖拽 | 平移地图 |
| 右键拖拽 | 旋转视角 |
| 滚轮 | 缩放远近 |
| 左键点击 | 选中建筑/矿点 |
| Esc | 取消选中 |

## 项目结构

```
src/
├── main.jsx                   # React 入口
├── index.css                  # 全局样式
├── App.jsx                    # 主布局 + 状态管理（stats 合并更新）
├── components/
│   ├── AppHeader.jsx          # 顶部标题栏
│   ├── SidePanel.jsx          # 右侧信息面板（操作说明/加载进度/统计）
│   └── Viewport.jsx           # 3D Canvas 容器
├── asset/
│   └── glTF/                  # glTF 模型资源
└── three/
    ├── SceneManager.js        # Three.js 场景总控（异步加载资产、创建实体/矿点/Mike）
    ├── AssetLoader.js         # glTF 资产加载（静态资产 + 带动画的 Mike）
    ├── Terrain.js             # Lost Temple 风格地形（含河道雕刻/颜色）
    ├── Water.js               # 水面层
    ├── EntityManager.js       # 建筑/树/装饰放置 + 建筑碰撞体生成
    ├── MineralManager.js      # 矿点生成 + 矿点碰撞体
    ├── PlayerController.js    # Mike：移动/动画/第三人称默认视角/碰撞
    └── InputController.js     # Raycaster：光标 + 点击选中
```

## 常见问题（Troubleshooting）

- **首次加载很慢/浏览器一段时间黑屏**
  - 地形与资产初始化会有一次性开销，等几秒到几十秒属于正常现象（取决于机器性能）。
- **FPS 很低**
  - 场景三角面较高；已通过 InstancedMesh 控制 Draw Calls，但不同机器/GPU 差异很大。
  - 可尝试降低 `Terrain` 的 `segments` 或减少树/装饰数量。

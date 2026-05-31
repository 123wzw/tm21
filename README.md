# 🎵 Score Editor - Collaborative Music Score Editor

一个基于 Tauri + Fabric.js + Yjs CRDT 技术的桌面端协作式乐谱编辑器。

## 技术栈

### 桌面端 (Desktop)
- **Tauri 1.x** - Rust 后端 + Web 前端的桌面应用框架
- **React 18** - 前端 UI 框架
- **TypeScript** - 类型安全
- **Fabric.js** - Canvas 2D 渲染引擎，用于绘制五线谱和音符
- **Yjs** - CRDT 库，实现离线协作
- **Rust y-crdt** - Rust 端 CRDT 实现
- **SQLite** (Tauri 内置) - 本地数据存储
- **printpdf** - Rust PDF 导出库

### 同步服务器 (Server)
- **Node.js + Express** - Web 服务器
- **WebSocket (ws)** - 实时通信和 awareness 广播
- **PostgreSQL** - 服务端权威数据存储
- **Yjs + y-protocols** - CRDT 同步协议

### 共享模块 (Shared)
- 类型定义、常量
- MusicXML 导入导出逻辑
- 工具函数

## 核心功能

### ✅ 已实现
1. **新建乐谱** - 支持自定义拍号 (4/4, 3/4, 6/8 等)
2. **五线谱渲染** - Fabric.js 绘制专业的五线谱
3. **音符放置** - 点击放置全音符、二分、四分、八分、十六分音符
4. **音符删除** - 选中后按 Delete/Backspace 删除
5. **音高提示** - 鼠标悬停显示音高 (C4, D5 等)
6. **本地存储** - SQLite 保存乐谱副本
7. **MusicXML 导入导出** - 标准音乐格式支持
8. **PDF 导出** - Rust printpdf 库生成 PDF
9. **CRDT 基础** - Yjs 文档模型和更新合并
10. **同步服务器** - WebSocket 实时同步
11. **Awareness 广播** - 协作者光标位置、选区同步

### 🚧 待完善
- 更丰富的音符符号 (附点、连音线、延音线等)
- 多声部支持
- 播放功能 (Web Audio API)
- 撤销/重做
- 乐谱版本历史
- 冲突解决 UI

## 项目结构

```
tm21/
├── desktop/                 # Tauri 桌面应用
│   ├── src/                 # React 前端
│   │   ├── components/      # UI 组件
│   │   ├── store/          # 状态管理
│   │   ├── utils/          # 工具函数
│   │   └── styles.css      # 样式
│   ├── src-tauri/         # Rust 后端
│   │   └── src/
│   │       ├── main.rs    # Tauri 主入口和命令
│   │       ├── db.rs      # SQLite 数据库
│   │       ├── pdf.rs     # PDF 导出
│   │       ├── crdt.rs    # y-crdt 集成
│   │       ├── sync.rs    # WebSocket 同步客户端
│   │       └── models.rs  # 数据模型
│   └── package.json
├── server/                 # Node.js 同步服务器
│   └── src/
│       ├── index.ts       # 服务器入口
│       ├── db/            # PostgreSQL 集成
│       ├── sync/          # 同步管理器
│       └── routes/        # API 路由
├── shared/                # 共享模块
│   └── src/
│       ├── types.ts       # 类型定义
│       ├── constants.ts   # 常量
│       └── musicxml.ts    # MusicXML 导入导出
└── package.json           # Monorepo 根配置
```

## 快速开始

### 环境要求
- Node.js >= 18
- Rust >= 1.70 (Tauri 要求)
- PostgreSQL >= 14 (服务器)
- Tauri 开发环境 (WebView2 / Xcode / WebKitGTK)

### 安装依赖

```bash
# 根目录安装
npm install

# 或者分别安装
cd shared && npm install
cd ../desktop && npm install
cd ../server && npm install
```

### 编译共享模块

```bash
cd shared
npm run build
```

### 运行同步服务器

```bash
# 1. 设置环境变量
cd server
cp .env.example .env
# 编辑 .env 配置数据库连接

# 2. 启动服务器
npm run dev
```

### 运行桌面应用

```bash
cd desktop
npm run tauri dev
```

### 构建生产版本

```bash
# 构建共享模块
cd shared && npm run build

# 构建服务器
cd ../server && npm run build

# 构建桌面应用
cd ../desktop && npm run tauri build
```

## 工作流程

### 新建乐谱
1. 打开应用 → 点击 "New Score"
2. 输入标题，选择拍号
3. 自动创建 4 小节空白五线谱

### 编辑乐谱
1. 工具栏选择音符类型 (全音符 / 二分 / 四分等)
2. 点击五线谱放置音符
3. 选中音符后按 Delete 删除
4. 自动保存到本地 SQLite

### 协作流程
```
用户A编辑 → Yjs生成更新 → 本地存储 → WebSocket发送 → 服务器
                                                          ↓
用户B ← WebSocket接收 ← 广播给其他协作者 ← 合并到权威副本
  ↓
合并到本地文档 → 重新渲染
```

### 离线协作
1. 断网时继续编辑，所有操作记录在 Yjs 更新队列
2. 联网后自动连接服务器
3. 发送本地积累的更新
4. 接收服务器的合并状态
5. CRDT 自动解决冲突

## 数据格式

### MusicXML
标准 MusicXML 3.1 / 4.0 格式，支持导入导出到 Finale、Sibelius、Musescore 等软件。

### 内部数据结构
```typescript
interface Score {
  id: string;
  title: string;
  composer?: string;
  measures: Measure[];
  timeSignature: { beats: number; beatType: number };
  keySignature: { fifths: number; mode: 'major' | 'minor' };
  clef: 'treble' | 'bass' | 'alto' | 'tenor';
  yjsState: Uint8Array;  // CRDT 状态
}
```

## API 接口

### REST API
- `GET /api/scores` - 获取乐谱列表
- `GET /api/scores/:id` - 获取乐谱详情
- `POST /api/scores` - 创建乐谱
- `PUT /api/scores/:id` - 更新乐谱
- `DELETE /api/scores/:id` - 删除乐谱
- `GET /api/scores/:id/collaborators` - 获取协作者
- `GET /api/health` - 健康检查
- `GET /api/stats` - 服务器状态

### WebSocket 消息
```typescript
// 加入文档
{ type: 'join', docId: 'score_123' }

// Yjs 同步
{ type: 'sync', docId: 'score_123', data: Uint8Array }

// Awareness 更新
{ type: 'awareness', docId: 'score_123', awareness: Uint8Array }
```

## 开发说明

### 前端组件
- **ScoreEditor** - 核心编辑器，Fabric.js Canvas 封装
- **Toolbar** - 工具栏，音符类型选择、导出
- **ScoreList** - 左侧乐谱列表
- **NewScoreModal** - 新建乐谱对话框
- **SyncStatus** - 同步状态指示器

### Rust 命令 (Tauri invoke)
```typescript
// 初始化数据库
invoke('init_database')

// CRUD 操作
invoke('list_scores')
invoke('get_score', { id })
invoke('save_score', { score })
invoke('delete_score', { id })

// 导出
invoke('export_pdf', { score_data, title, output_path })
invoke('export_musicxml', { score, output_path })
invoke('import_musicxml', { file_path })

// CRDT
invoke('apply_yjs_update', { score_id, update })
invoke('get_yjs_state', { score_id })

// 同步
invoke('connect_sync_server', { server_url, user_id })
invoke('send_awareness', { doc_id, awareness })
```

## 许可证

MIT

# Feature Map & Harness 审核工作台（通用 React 模板）

一个独立、标准的 **React 19 + TypeScript + Vite + React Flow** 双视图前端模板，包含两个联动页面并支持打包为单文件离线 HTML：

1. **功能地图 Feature Map**：人机共享词汇表、功能演化节点地图与节点内直白交互动画。
2. **Harness 审核结果**：极简深色极客风倒金字塔可视化、0%–100% 委托范围信任度仪表、折叠式详细证据、一键导出规范 Markdown 报告，以及从扣分项直接跳回功能地图对应节点。

## 目录结构

```text
feature-map-template/
├── package.json                # dev / typecheck / build / preview
├── tsconfig.json               # 继承 tsconfig.app.json（配合 tsconfig.node.json 分离检查）
├── vite.config.ts              # 支持单文件打包、base:'./' 与反代 Host 放行
├── index.html                  # 页面入口
├── public/                     # 静态资源目录（随 dist/ 一同分发时可用）
└── src/
    ├── main.tsx                # React 19 挂载入口
    ├── App.tsx                 # 双视图工作台主组件
    ├── data/
    │   ├── feature-map.json    # 功能地图事实源
    │   └── harness-audit.json  # Harness 审核结果事实源
    ├── types/feature-map.ts    # 强类型数据结构定义
    ├── utils/
    │   ├── layout.ts           # Dagre 自动布局
    │   └── copyText.ts         # 兼容离线 file:// 与 HTTP 的剪贴板工具
    ├── styles/index.css        # 双视图主题样式
    └── components/
        ├── FeatureNode.tsx     # 自定义功能节点卡片
        ├── DetailDrawer.tsx    # 放大预览、提需求话术、代码与验收详情、共享词典
        ├── AuditDashboard.tsx  # 极简极客风 Harness 审核结果可视化页
        └── animations/         # 3 种 JSON 驱动通用动画 + 1 个自定义扩展槽
```

## 快速上手

1. 将本目录复制到目标项目（例如 `tools/feature_map/`）。
2. 安装依赖并启动预览：

```sh
npm install
npm run dev       # 本地热更新预览（默认 0.0.0.0:5173）
npm run typecheck # 严格 TypeScript 检查
npm run build     # 产出单文件离线 HTML：dist/index.html
npm run preview   # 托管生产构建（默认 0.0.0.0:4173，适合内网穿透/反代预览）
```

## 如何适配到你的项目

1. **只改事实源即可起步**：编辑 `src/data/feature-map.json`，填入项目的业务功能节点、口头别名、行为契约、代码路径、验收方式及演化边（`kind: "evolve"` 表示功能演化，`kind: "feed"` 表示数据／依赖流）。
2. **把真实界面嵌进对应功能节点（不单拆 UI 节点）**：
   - **随 `dist/` 目录一起部署（HTTP/静态托管）**：可将真实截图放入 `public/frames/`，并在 `visual.steps[].image` 填写 `"./frames/xxx.png"`（分发时需连同 `dist/frames/` 目录一并拷贝）。
   - **严格单文件离线分发（仅发单个 `dist/index.html`）**：`vite-plugin-singlefile` 仅内联源码静态 `import` 资源与 data URL，不会打包 JSON 字符串引用的 `public/` 文件；此时请将截图转为 `data:image/png;base64,...` 写入 `image` 字段，或在自定义动画组件中通过 ES `import` 静态引入。
   - 纯后台机制可直接选用 `flow-switch`（主备／分支流转）或 `slot-ring`（队列／缓存槽位）。
3. **需要专属物理或交互动效时**：在 `src/components/animations/CustomAnimations.tsx` 注册新组件，并在 `feature-map.json` 中使用 `{ "kind": "custom", "name": "你的动画名" }`。

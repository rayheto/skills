# Feature Map · 架构与可信度工作台通用模板

本模板为 `harness-engineering` Skill 随附的**项目无关四页精密画布工作台**（React 19 + TypeScript + Vite + `vite-plugin-singlefile`），打包为单文件离线 HTML，无外部网络请求依赖。

## 四页结构

1. **功能地图**：精密画布（缩放、平移、自动整理、缩略图、搜索、状态筛选、全局播放控制、共享词典、变更清单）与可调宽侧栏抽屉（行为示意播放/暂停/重播/放大、理解行为/准备变更双入口、架构预览与直达、关联决策与证据边界）。
2. **架构设计**：独立大画布，左侧分层视图选择、中心可平移缩放/适配全图/全屏/图源切换、右侧可调宽组件详情。支持节点选择、上下游高亮、子图钻取与回退、双向跳转功能地图与设计决策、源码定位与认识论/证据状态展示。
3. **可信度**：暗色五层 Poteto 信任倒金字塔工作台，支持多委托范围切换、逐层证据展开、一键复制规范 Markdown 报告与扣分项直达功能地图。
4. **设计决策**：独立决策清单，支持按认识论状态（`提取事实` / `已确认` / `推断` / `未知`）与关联功能筛选，展示依据、权衡、复审触发条件、待确认项及双向跳转。

## 数据驱动与零改源码构建

所有项目内容均放在外部项目资产目录中（`data/*.json` + 可选 `extensions/*.tsx`），无需修改本模板前端源码：

```sh
python3 ../../scripts/validate_workbench_data.py <assets>/data --require-full-feature-arch-coverage
python3 ../../scripts/build_workbench.py \
  --skill-root ../.. \
  --assets <assets> \
  --out ./dist-workbench
```

- 仅提供旧版 `feature-map.json` + `harness-audit.json` 时自动安全降级，不会编译报错或运行白屏。
- 若 `feature-map.json` 引用了未注册的 `custom` 动画名，前端自动渲染 `GenericBehaviorFallback` 通用行为示意并明示降级状态。
- 本地直接运行最小公开示例：`npm install && npm run build`。

## 版本核对与升级

在各页顶部点「版本」查看 Skill、模板、项目源码和 UTC 生成时间。项目源码取自 feature-map.json 的 project.revision，请在核对实际提交后填写。留空时显示「未提供」。生成时间不代表审计或项目测试时间。

从双视图迁移时，先备份旧工作台，将原有 JSON 放入项目资产的 data/，按需补充架构、决策和证据。保留原动画源码，按扩展接口迁移并逐个核验。只使用可信的 TSX 扩展。先在新目录运行 build_workbench.py，再核对 build-manifest.json、节点、连线、动画及审核跳转。保留旧产物供回退。

# 架构工作台数据提取、核对与构建指南

本指南面向需要为任意仓库生成或增量维护**离线单文件 Feature Map 架构工作台**的 agent。工作台全部页面（`功能地图` / `架构设计` / `可信度` / `设计决策`）均由可编辑 JSON 数据驱动，**禁止在构建业务项目时修改模板通用前端源码**。

## 1. 数据文件与向后兼容

工作台支持 5 个数据文件（位于项目外部资产目录 `data/`）：

| 文件 | 必需 | Schema | 缺失时降级行为 |
| --- | --- | --- | --- |
| `feature-map.json` | 是 | [feature-map.schema.json](../assets/schemas/feature-map.schema.json) | 不可缺；定义功能节点、边、术语、行为契约与示意配置 |
| `harness-audit.json` | 否 | [harness-audit.schema.json](../assets/schemas/harness-audit.schema.json) | `可信度`页显示空态提示，不白屏 |
| `architecture.json` | 否 | [architecture.schema.json](../assets/schemas/architecture.schema.json) | `架构设计`页自动从 `feature-map.json` 派生降级关系图并明示缺失 |
| `decisions.json` | 否 | [decisions.schema.json](../assets/schemas/decisions.schema.json) | `设计决策`页显示空态提示，功能侧栏提示未加载决策 |
| `design-assets.json` | 否 | [design-assets.schema.json](../assets/schemas/design-assets.schema.json) | 功能抽屉证据区安全降级为“尚未建立行为证据” |

旧版只含 `feature-map.json` + `harness-audit.json` 的项目可直接构建运行。

## 2. 从仓库只读提取与核对步骤

1. **锁定基线版本**：先记录当前只读基线 `git rev-parse HEAD`（或发布标签），所有 `source.revision` 与 `snapshot` 必须与此对齐；若沿用历史审计结果，显式在 `harness-audit.json` 的 `meta.snapshotBanner` 与 `meta.snapshotWarning` 标明未在当前版本复验。
2. **提取功能与行为契约**：对照入口文件、核心模块、测试与 README，填写 `feature-map.json`。当前静态核对结果写入 `currentBehavior`，不覆写历史规划与旧状态声明。
3. **分层构建 `architecture.json`**：按问题选图，不为凑数复用无关节点：
   - `system`（系统全景）：端到端边界与模块协作；复合模块可配 `subViewId` 支持子图钻取与回退。
   - `model` / `dataflow`（模型结构 / 数据流）：仅填写源码可查的张量维度、接口协议或状态字段，附精确 `path:line`。
   - `sequence`（生命周期时序）：用 `participants` + `steps` 表达缓存、队列、并发或状态机顺序；推算公式须注明“非峰值内存/延时实测”。
   - `deployment`（部署与 CI 边界）：显式隔离主机、构建门禁、目标运行环境与本地排除区。
   - **全覆盖原则**：确保每个 Feature 至少在一个有意义的架构视图或节点上建立双向关联，禁止把无关节点硬绑到其他功能。
   - **自动排版与正交避障**：通用前端模板会自动测量真实卡片尺寸、对长边标签折行并按分组标题与走线走廊动态规划行列间距；`architecture.json` 中的 `x`/`y` 只需表达逻辑行列与分组归属，无需手工硬调像素避免遮挡。
4. **沉淀 `decisions.json` 与认识论分层**：每条决策显式标注四类状态之一，严禁混同：
   - `extracted_fact`（提取事实）：源码、配置或清单直接可见，必须附 `sourceRefs`。
   - `confirmed`（已确认）：有明确项目记录、执行证据或人工裁决支撑，必须附 `sourceRefs` 且 `origin` 不得为 `agent-inferred` / `unknown`。
   - `inferred`（推断）：基于源码结构或协议语义推演，须在 `pendingConfirmations` 写出待核实项。
   - `unknown`（未知）：源码中可见结果但缺少原始动机或运行实测，保留为空或待确认，不得补编理由。
5. **行为演示与外置自定义动画**：
   - 优先使用 JSON 驱动内置动画（`state-frames` / `flow-switch` / `slot-ring`）。
   - 如确需项目专属动画，放到项目资产目录 `extensions/*.tsx` 并导出 `EXTENSION_ANIMATIONS`，构建脚本会自动注入 `src/extensions/`，无需修改模板源码。
   - 若 `visual.kind === "custom"` 指向未注册名称，前端自动回退到可交互的通用行为示意并明示“未注册自定义动画”。

## 3. 增量维护与防失真原则

- 代码或接口变化后，只更新受影响的 `featureId`、架构节点与决策 `snapshot`；未复验的历史证据将 `freshness` 标为 `stale` 或 `unknown`，禁止把旧快照伪装成当前已测通过。
- 严禁将静态源码存在或示意轨迹（`illustrative`）提升为运行时 `verified` 结论。
- 公开或分享前脱敏一切私有路径、密钥、测试隐藏输入与真实运行日志。

## 4. 校验与离线单文件构建

```sh
# 1) 独立校验数据（重复 ID、悬空引用、过期证据、不当提升、全功能架构覆盖）
python3 scripts/validate_workbench_data.py <project-assets>/data --require-full-feature-arch-coverage

# 2) 从干净解包 Skill + 外部项目资产构建离线单文件 HTML（不改动模板前端源码）
python3 scripts/build_workbench.py \
  --skill-root <path/to/harness-engineering> \
  --assets <project-assets> \
  --out <output-dir> \
  --require-full-feature-arch-coverage
```

构建完成后检查 `<output-dir>/build-manifest.json`：确认 `frontend_source_modified: false`、`template_source_sha256` 与干净模板一致，并尽量保持 `output_bytes <= 524288`（512 KB）；若超限，精简冗余文本或拆分大图资源并另行提供可嵌入预览。

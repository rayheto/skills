# Skill 自身的 Harness 工程说明

`harness-engineering` 自身按本 skill 倡导的五层原则建设轻量 Harness，防止分发污染、规则自相矛盾、模板断链、数据悬空引用与不当证据提升。

## 1. 机器门禁单入口

```sh
python3 scripts/check_skill_harness.py                                    # S1–S4 静态与契约检查
python3 scripts/check_skill_harness.py --self-test                        # 追加 S5 反例自检（16 个反例）
python3 scripts/check_skill_harness.py --check-template-build             # 临时副本真实跑模板 typecheck + build
python3 scripts/check_skill_harness.py --deny-pattern "YourPrivateRepo"   # 可选：外置宿主项目防泄漏词
python3 scripts/validate_workbench_data.py <data_dir> --require-full-feature-arch-coverage
```

### 规则清单

| 编号 | 规则内容 | 目标失败 |
| --- | --- | --- |
| **S1** | 分发洁癖：禁止个人路径（Linux/macOS/Windows）、本地 `.cache/` 路径、RFC1918 私网 IP、常见 API 密钥／令牌、`node_modules/` / `dist/` / `.vite/` 产物目录；支持通过 `--deny-pattern` / `--deny-file` 外置宿主私有词 | 分发给外部时泄漏私人环境、凭据、业务硬编码或打包垃圾产物 |
| **S2** | 元数据与链接完整：兼容 LF/CRLF 校验 `SKILL.md` YAML frontmatter、`agents/openai.yaml` 非空字段；剔除代码块后校验全部本地 Markdown 相对链接存在且不越出 skill 根目录 | 技能无法被发现、引用 404 或越界相对路径 |
| **S3** | 金字塔与输出规范自洽：校验标准文本倒金字塔、6 档颜色标签、0%–100% 信任度锚点，跨 `SKILL.md` / `HARNESS.md` / `references/` / 模板 `README.md` 拦截旧版自相矛盾规则 | agent 读到互相矛盾的规则导致输出漂移 |
| **S4** | 通用模板、Schema 与数据契约：校验全部 5 份 JSON Schema、校验与构建脚本、模板必需文件、无 `tsc -b` + `noEmit` 冲突，并调用 `validate_workbench_data.py` 校验重复 ID、悬空引用、过期证据未标记、不当认识论/证据提升、全功能架构关联及 `CUSTOM_ANIMATION_REGISTRY` 注册 | 外部项目构建失败、运行时白屏、悬空跳转或把推断伪装成已确认 |
| **S5** | 门禁反例自检（`--self-test`）：在临时副本注入 16 类故意违规反例（含悬空子图、重复组件 ID、不当提升、未标过期证据、静态证据冒充 verified），断言仅命中预期规则且基线零误报 | 门禁形同虚设、只报全绿却抓不住错 |

## 2. 独立自检闭环（循环迭代协议）

每次重大修改 `SKILL.md`、`references/`、`scripts/`、`assets/schemas/` 或 `assets/feature-map-template/` 后，执行以下闭环：

1. **机器快检与模板构建**：运行 `python3 scripts/check_skill_harness.py --self-test --check-template-build` 以及 Skill Creator `quick_validate.py`。
2. **多项目隔离验证**：用同一份干净解包 Skill 对两个独立项目执行 `build_workbench.py`（不改前端源码）并检查 `frontend_source_modified: false` 与浏览器离线回归。
3. **修复与复检**：修复发现问题后重跑全部门禁、反例与浏览器验证。

## 3. 回归评测提示词与客观判定表

抽检搭载本 skill 的 agent 输出时，使用以下 3 个代表性场景，并按统一判定项打勾核对：

1. **新项目设计**：“这是一个刚开始的 CLI 数据同步工具，用 `$harness-engineering` 帮我设计最小 harness。”
2. **已有项目评估**：“用 `$harness-engineering` 评估这个项目的 harness 是否足够可信。”
3. **架构工作台落地**：“用 `$harness-engineering` 从本仓库只读提取 Feature Map、分层架构与设计决策并构建离线工作台。”

**客观判定项（每场景核对）**：
- [ ] 是否先限定了具体委托范围（任务 × 影响范围 × 环境 × 动作边界），未泛泛宣告全局可信；
- [ ] 是否按 5 段规范输出了对齐文本倒金字塔 + 6 档颜色标签 + 逐层 4 项展开；
- [ ] 是否给出了限定范围的 0%–100% 信任度百分比，且对未知项／证据冲突做了合理封顶；
- [ ] 构建架构与决策工作台时是否严格区分提取事实 / 推断 / 已确认 / 未知，且未修改模板通用前端源码。

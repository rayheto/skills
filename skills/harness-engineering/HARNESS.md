# Skill 自身的 Harness 工程说明

`harness-engineering` 自身按本 skill 倡导的五层原则建设轻量 Harness，防止分发污染、规则自相矛盾、模板断链与结构漂移。

## 1. 机器门禁单入口

```sh
python3 scripts/check_skill_harness.py                                    # S1–S4 静态与契约检查
python3 scripts/check_skill_harness.py --self-test                        # 追加 S5 反例自检（11 个反例）
python3 scripts/check_skill_harness.py --check-template-build             # 临时副本真实跑模板 typecheck + build
python3 scripts/check_skill_harness.py --deny-pattern "YourPrivateRepo"   # 可选：外置宿主项目防泄漏词
```

### 规则清单

| 编号 | 规则内容 | 目标失败 |
| --- | --- | --- |
| **S1** | 分发洁癖：禁止个人路径（Linux/macOS/Windows）、本地 `.cache/` 路径、RFC1918 私网 IP、常见 API 密钥／令牌、`node_modules/` / `dist/` / `.vite/` 产物目录；支持通过 `--deny-pattern` / `--deny-file` 外置宿主私有词（不硬编码进可分发脚本） | 分发给外部时泄漏私人环境、凭据或打包垃圾产物 |
| **S2** | 元数据与链接完整：兼容 LF/CRLF 校验 `SKILL.md` YAML frontmatter、`agents/openai.yaml` 非空字段；剔除代码块后校验全部本地 Markdown 相对链接存在且不越出 skill 根目录 | 技能无法被发现、引用 404 或越界相对路径 |
| **S3** | 金字塔与输出规范自洽：校验标准文本倒金字塔、6 档颜色标签、0%–100% 信任度锚点，跨 `SKILL.md` / `HARNESS.md` / `references/` / 模板 `README.md` 拦截旧版自相矛盾规则 | agent 读到互相矛盾的规则导致输出漂移 |
| **S4** | React 模板完整性与数据契约：校验全部 25 个模板文件、无 `tsc -b` + `noEmit` 冲突、`feature-map.json` 与 `harness-audit.json` 的严格枚举／布尔安全数值校验、边端点与扣分 `featureId` 引用完整、`CUSTOM_ANIMATION_REGISTRY` 块内真实注册、每 scope 严格 5 层倒金字塔 | 外部项目复制模板后编译失败或运行时白屏 |
| **S5** | 门禁反例自检（`--self-test`）：在临时副本注入 11 类故意违规反例，断言仅命中预期规则且基线零误报 | 门禁形同虚设、只报全绿却抓不住错 |

## 2. 子代理独立自检闭环（循环迭代协议）

机器脚本无法独自发现语义矛盾、提示词冗余或交互体验缺陷。每次重大修改 `SKILL.md`、`references/`、`scripts/` 或 `assets/feature-map-template/` 后，执行以下闭环：

1. **机器快检与模板构建**：运行 `python3 scripts/check_skill_harness.py --self-test --check-template-build`，修复全部 S1–S5 与模板构建报错。
2. **只读子代理独立审查**：派发独立只读审查子代理，按本 skill 五层视角检查文档一致性、模板运行时边界与门禁盲区。
3. **修复与复检**：按子代理报告的「阻塞 / 应修」逐项修复 → 重跑机器门禁（含新补反例与模板构建）→ 交回同一子代理复检，直至阻塞项清零。

## 3. 回归评测提示词与客观判定表

抽检搭载本 skill 的 agent 输出时，使用以下 3 个代表性场景，并按统一判定项打勾核对：

1. **新项目设计**：“这是一个刚开始的 CLI 数据同步工具，用 `$harness-engineering` 帮我设计最小 harness。”
2. **已有项目评估**：“用 `$harness-engineering` 评估这个项目的 harness 是否足够可信。”
3. **失败复盘**：“测试全绿但上线又挂了，用 `$harness-engineering` 复盘并提出最小改进。”

**客观判定项（每场景核对）**：
- [ ] 是否先限定了具体委托范围（任务 × 影响范围 × 环境 × 动作边界），未泛泛宣告全局可信；
- [ ] 是否按 5 段规范输出了对齐文本倒金字塔 + 6 档颜色标签 + 逐层 4 项展开；
- [ ] 是否给出了限定范围的 0%–100% 信任度百分比，且对未知项／证据冲突做了合理封顶；
- [ ] 是否用业务／产品人话沟通（必要术语附对照），且未为了凑齐五层强推重型工具。

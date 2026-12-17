# Skills

可复用的 agent skills，围绕具体项目的目标、证据和反馈持续改善工程实践。

## 当前收录

| Skill | 用途 |
| --- | --- |
| [Harness 工程共建](skills/harness-engineering/SKILL.md) | 与用户共同设计项目 harness、按五层颜色分档与 0%–100% 信任度审查可信边界，并提供可复用的四页可视化工作台模板（功能地图、架构设计、可信度、设计决策）。 |

## Harness 工程共建

`harness-engineering` 是方法论 skill，适用于三个场景：

- **新项目**：从代表性任务、验收条件与主要失败方式出发，共同设计最小 harness。
- **已有项目**：按标准倒金字塔颜色分档与 0%–100% 限定委托信任度审查证据链，区分配置存在、执行成功与实际检出能力。
- **持续改进**：复盘重复审查、返工与失败，通过最小反例实验与双向人机共享词汇表（Feature Map）持续迭代。

代码结构、工程检查、行为验证、文字指引和人工审查是五个分析视角。每层的具体机制、工具与投入都按项目实际选择，无需填满固定清单。

默认进行只读分析、共建讨论与验证方案设计。实际实施与前端工作台模板落地由用户的后续授权任务决定。

调用示例：

```text
使用 $harness-engineering，先了解当前项目和我希望交给 agent 的任务，
与我一起评估现有 harness 是否足够可信，并讨论最有价值的下一项改进。
```

## 使用方式

将 `skills/harness-engineering/` 完整目录导入所用 agent 支持的 skills 位置，保留 `SKILL.md`、`agents/`、`references/`、`scripts/` 与 `assets/` 的相对结构；具体路径与加载方式以对应工具为准。

- 核心文档：[SKILL.md](skills/harness-engineering/SKILL.md)
- 参考资料：[五层分析](skills/harness-engineering/references/layer-guide.md)、[可信度审查](skills/harness-engineering/references/trust-review.md)、[对话与工作记录](skills/harness-engineering/references/working-dialogue.md)、[来源与方法边界](skills/harness-engineering/references/source-notes.md)
- 可选前端模板：[Feature Map & Harness 审核工作台（React + TypeScript + Vite）](skills/harness-engineering/assets/feature-map-template/README.md)
- Skill 自身 Harness 门禁：[HARNESS.md](skills/harness-engineering/HARNESS.md)（CI 自动运行 `python3 skills/harness-engineering/scripts/check_skill_harness.py --self-test --check-template-build`）

## 来源

Harness skill 的出发点来自 Lauren Tan 的演讲 [All Code Is Slop (Except Mine)](https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine) 与其中的信任倒金字塔。跨项目的证据审查、规范化颜色分档与信任度校准口径、双向共享词汇表（Feature Map）与可视化工作台模板是本 skill 的方法论与工程补充；具体团队案例不作为通用规定。

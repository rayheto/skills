# Skills

可复用的 agent skills，围绕具体项目的目标、证据和反馈持续改善工程实践。

## 当前收录

| Skill | 用途 |
| --- | --- |
| [Harness 工程共建](skills/harness-engineering/SKILL.md) | 与用户共同设计项目 harness、评估已有 harness 的可信边界，并从真实失败中持续改进。 |

## Harness 工程共建

`harness-engineering` 是方法论 skill，适用于三个场景：

- **新项目**：从代表性任务、验收条件与主要失败方式出发，共同设计最小 harness。
- **已有项目**：检查约束和反馈的实际作用，区分配置存在、执行成功与能否检出目标错误，给出限定范围的信任判断。
- **持续改进**：复盘重复审查、返工与失败，比较适合项目的改进方式，通过新证据调整委托范围。

代码结构、工程检查、行为验证、文字指引和人工审查是五个分析视角。每层的具体机制、工具与投入都按项目实际选择，无需填满固定清单。

默认进行只读分析、共建讨论与验证方案设计。实际实施由用户的后续任务决定。

调用示例：

```text
使用 $harness-engineering，先了解当前项目和我希望交给 agent 的任务，
与我一起评估现有 harness 是否足够可信，并讨论最有价值的下一项改进。
```

## 使用方式

将 `skills/harness-engineering/` 完整目录导入所用 agent 支持的 skills 位置，保留 `SKILL.md`、`agents/` 和 `references/` 的相对结构；具体路径与加载方式以对应工具为准。

参考文件按需读取：

- [五层分析](skills/harness-engineering/references/layer-guide.md)
- [可信度审查](skills/harness-engineering/references/trust-review.md)
- [对话与工作记录](skills/harness-engineering/references/working-dialogue.md)
- [来源与方法边界](skills/harness-engineering/references/source-notes.md)

## 来源

Harness skill 的出发点来自 Lauren Tan 的演讲 [All Code Is Slop (Except Mine)](https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine) 与其中的信任倒金字塔。跨项目的证据审查、对话迭代与信任范围设计是本 skill 的方法论补充；具体团队案例不作为通用规定。

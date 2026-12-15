# 第二轮 · 低成本执行与按需规划

## 冻结实验

比较同一项允许 Worker 执行、可在隔离主机验证、有一定难度的真实缺陷。排除需要硬件、重大架构选择或专家实现的任务。没有合适任务就报告不适用，不降风险。独立目录禁止访问历史答案、其他组会话、隐藏验收器和参考修复。冻结缺陷源码和 Skill SHA、原始需求、可见测试、时间及工具预算、盲审规则、独立验收集。先校准缺陷版本和历史正确版本。将同义警告按行为和恢复指引计一次，只有协议明定的文本才精确匹配。潜在挂起及清理顺序问题用有界超时与故障模拟对所有版本同测，未能触发的审查疑点单列。

- A 组使用独立 DeepSeek，D 组使用独立 Astra medium 实现，E 组使用 DeepSeek 和 route.py。D 属于旗舰实现，另需明确授权。未获授权就只跑 A/E，不能宣称等效 Astra。
- A/E 获得相同初始材料。使用相同的可见测试检查点和总时间上限，规划计入 E 组时间。A 在阻塞时自行诊断，E 最多请求一次定向规划。首次声明交付或预算用尽即冻结。提交前可见测试迭代单列，不向任何组回传隐藏验收结果。若 E 未触发升级，记录为重复独立执行，不能推断规划收益。
- 由独立盲审对匿名快照统一评分，固定原始结果，事后修正另列。建议分阶段测多个不同任务并轮换组序。保留卡住、超时和未完成样本。小样本只看迹象。

## E 组路由

在 Skill 目录执行 python3 scripts/route.py state.json 或从标准输入读 python3 scripts/route.py -。只返回下一步建议，不会启动模型。状态由受信任的协调程序或实验员维护，Worker 不得改写。以下为完整起点示例，真实运行换为冻结基线标识和行为编号。checks 只在协调侧使用。

```json
{"task":"usb-recovery","baseline":"fixture-v1","policy":"bounded","checks":["normal","recover"],"events":[]}
```

初始 policy 只能取一个值。先核对授权，再按最高限制选择。owner 表示需要用户决定，specialist 表示必须专家处理，unknown 表示先调查。仅在范围可控、可逆、可独立验证、无专家要求时用 bounded。不得自行用 bounded 覆盖旧契约或 Lean 专家卡。未核实权限时不要派发。

事件按时间追加，每项 evidence 是不同的真实记录引用。事件会结束当前执行片段，除 start 外均需前一动作实际完成。先核实原会话状态，续接同一 Worker 时不创建重复进程。以下示例为一次阻塞后恢复的 events 数组。

```json
[
  {"kind":"start","evidence":"session/1"},
  {"kind":"stalled","evidence":"trace/1"},
  {"kind":"advice","evidence":"planner/1"},
  {"kind":"start","evidence":"session/1/resume"},
  {"kind":"submit","evidence":"diff/1","snapshot":"build-1"},
  {"kind":"result","evidence":"review/1","snapshot":"build-1","outcomes":{"normal":"pass","recover":"pass"},"review":"pass"}
]
```

逐条回放。输出 worker 时只交付原需求、边界和必要证据。响应 start 后 wait，等待事件，禁止让模型轮询。progress 表示可见检查失败但得到新的可观察证据，允许一次自主修正。再次 progress 或 stalled（同一故障无新证据或无法继续的具体技术选择）请求 planner。只交给 Astra medium 一个问题、失败样本、相关约束和必要片段，建议输入不超过 2000 字符。仅返回决定、依据和一条验证方式，不写实现。收到 advice 再交回 Worker。用尽规划次数后再次遇到需规划的阻塞则 hold。scope、risk、ambiguous 暂停并交用户，infra 单列环境故障，不消耗专家预算。不得用升级规避审批。

submit 后只允许 blind_review。result 的 snapshot 要与冻结快照一致，outcomes 覆盖全部检查，和 review 均只接受 pass、fail、unknown、conflict。全部通过输出 host_pass，仅代表主机实验通过。板测与提交门禁不变。退出码 1 表示输入或转换错误，2 表示暂停或需要其他角色，0 仍须读取 action。decision_id 供外部调度器去重；程序无持久锁，不验证引用内容、权限或日志真实性，不可直接据此执行有副作用操作。此状态机为 Python 测试覆盖，未纳入 Lean 定理。

## 用量归因

在首个请求前、各阶段边界及结束时执行 bl usage token-plan --config token-plan 并采集 Codex 快照。每个会话写入起止时间、角色、实际模型和等级、请求 ID、累计计数起止值、缓存读写口径、可见测试次数、首次改动时间和交付时间。按请求 ID 去重，同会话累计值做差，输入已含缓存时不得再加缓存。不同池分别列示，缺失、限额重置或共享并发标未知。外层 Orch、操作员、Planner、Worker、Reviewer 分开列，公共准备成本单列，报告端到端总量和纯实现量。用程序汇总，模型只读短摘要及失败片段。不要将 Token 数量当作货币或预估节省。

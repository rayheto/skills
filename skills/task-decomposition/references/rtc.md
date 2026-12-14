# 示例 · RTC 快速重连

以下为演练材料，接口约定、数字和版本均为假设，不代表任何真实仓库或实测结果。

假设已有回放器可按会话标识暂停清理，并可观察资源释放和接收帧。产品已确认允许快速重连。否则先只读确认重连语义、资源归属及观测入口，阻塞依赖这些假设的实现。

```yaml
feature: RTC-disconnect
revision: 1
baseline: fixture-v1 / 模拟器与一块测试板
behavior: A 断开后允许 B 启动，A 的延迟清理不得终止 B。保持协议和其他录音模式不变。
decisions: [演练约定 D1 按会话标识区分资源，沿用既有停止入口]
unknowns: [板上能否控制回调顺序由 T1 确认]
acceptance:
  AC0:
    setup: 模拟器和板端调试构建
    stimulus: 检查可控暂停点及会话级观测入口
    expect: 能识别 A 与 B，能复现指定顺序并统计释放次数
    reject: 只有全局停止日志或无可控顺序
    evidence: 接口定义与现有回放记录
  AC1:
    setup: A 正在传输，启用资源计数
    stimulus: 连续发送两次 A 的停止事件，排空工作队列
    expect: A 的每个独占资源释放一次且无残留
    reject: 重复释放、遗漏或崩溃
    evidence: 带会话及资源标识的事件轨迹
  AC2:
    setup: A 正在传输，记录 B 的接收帧
    stimulus: 暂停 A 清理，启动 B，恢复 A 清理，再注入 10 帧带序号的 B 数据
    expect: B 保持活动且收到全部 10 个对应序号，B 资源无释放事件
    reject: A 清理后 B 停止、缺帧或释放 B 的资源
    evidence: 回调顺序、接收端序列与资源轨迹
tasks:
  - id: T1
    owner: Terra
    state: ready
    needs: []
    exclusive: []
    inputs: [fixture-v1 回放接口和既有轨迹]
    action: 只读定位停止入口、资源归属和观测点
    writes: []
    forbidden: [改代码、操作板卡]
    invariants: [标明每个事实的来源]
    checks: [AC0]
    deliver: [入口定位、可复现性结论]
    stop_if: [缺会话标识或暂停点时交 Planner]
  - id: T2
    owner: DeepSeek
    state: waiting
    needs: [T1]
    exclusive: [rtc-session]
    inputs: [T1 核实的入口、D1、原始 AC1 与 AC2]
    action: 在既有停止入口按会话归属清理并补回放测试，先复现再修复
    writes: [T1 确认且获授权的停止处理函数, 回放用例]
    forbidden: [改变协议、重写调度器、放宽断言]
    invariants: [清理幂等、会话隔离]
    checks: [AC1, AC2]
    deliver: [差异、修复前后同输入的轨迹、构建标识]
    stop_if: [需新增同步机制或修改资源所有权时交 Planner]
  - id: T3
    owner: Terra
    state: waiting
    needs: [T2]
    exclusive: [board-1]
    inputs: [T2 构建及原始 AC1 与 AC2]
    action: 核对板测授权、烧录状态与构建标识后在实板重复两个场景
    writes: [已授权的测试板, 证据目录]
    forbidden: [改源码、提交、开始下一功能]
    invariants: [板卡独占、受测版本一致]
    checks: [AC1, AC2]
    deliver: [板号、构建标识、逐项原始日志]
    stop_if: [授权缺失或版本不符交 Orch，观测不足交 Planner]
```

## Reviewer 判断示例

- 只有 B 重连成功的截图，缺少 A 清理恢复后的接收轨迹。AC2 未验证，补采后半段。
- 当前产物为 B17，板测报告来自 B16。当前版本板测未验证，核对产物并补测，禁止放行。
- B17 日志表明 A 清理后释放了 B 的资源，即使 10 帧全部收到，AC2 仍失败。将资源事件作为最小反例退回 T2。
- 中断时 T3 已发出烧录命令但回执缺失。先查询原会话、板卡和构建标识，不重复烧录。关键审查完成后按授权提交，确认提交与受测内容一致才可开始下一功能。

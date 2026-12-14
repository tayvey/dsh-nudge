# dsh-nudge 通知触发点调研

依据 DeepSeek Harness 在 2026 年 12 月 14 日发布的候选版 [`dsh-v0.3.0-rc.2`][release]。下文区分 dsh 提供的事件和插件建议采用的策略。已核对官方文档、类型及调用点，尚未在 Windows 或 WSL 上实测通知。

**建议优先提醒开发者回来处理请求，其次提醒查看结果。** 普通对话可以判断「本轮回复结束」，显式 Goal 可以判断「目标完成」。两者需要不同的提示文案。例如，启动后台测试后，dsh 可以先结束回复，测试结果稍后才返回。

## 哪些时刻值得提醒

建议用 dsh 原生插件。该版本的 [Claude Code 钩子兼容层][hooks] 不支持 `Notification`、`PermissionRequest` 和 `TaskCompleted`。

表中的「会话记录」由宿主插件订阅 [`session/event`][events]，再按 `event.type` 分流。「直接事件」可用 `ctx.on` 监听。可选功能只有在对应插件加载且实际运行时才会产生事件。

| 开发者看到的情况 | dsh 提供的信号 | 建议的默认行为 |
| --- | --- | --- |
| [操作需要审批][approval] | 直接事件 `approval/request`，界面卡片 `kind = approval` | 仍待决定时响铃并弹窗，显示会话名和工具名 |
| [电脑操作需要授权][cua] | 直接事件 `user-questions/request`，其中问题的 `intent.kind = approval` | 与普通审批同级，避免误归为普通提问 |
| [需要回答或选择][questions] | 直接事件 `user-questions/request`，载荷包含一组 `questions` | 每批提醒一次，支持单选、多选和自填 |
| [需要审阅计划][plan] | 同一提问事件，问题的 `intent.kind = plan-review` | 提醒「计划待审阅」。切换 `plan/mode` 时静默 |
| [显式目标受阻或完成][goal] | 会话记录 `goal/change`，检查 `event.data.operation` 为 `block` 或 `complete`。也可订阅直接事件 `goal/changed` | 受阻时优先提醒，可读 `goal.blockedReason`。完成时只报一次「目标已完成」 |
| [普通对话回复结束][turn] | 会话记录 `turn/end`，`event.data.reason.kind = completed` | 仅主会话有实际回复、回到空闲且没有更重要提醒时，轻响并提示「本轮回复已结束」 |
| [执行失败、被阻止、达到输出上限][turn] | 同一记录，原因分别为 `error`、`blocked`、`max-tokens` | 按原因提醒查看。单次工具报错、模型自动重试先静默 |
| [后台任务结束][jobs] | 有所属会话的任务写入 `job/settled`，状态为 `completed`、`failed` 或 `killed` | 默认仅报失败，长任务可单独开启完成通知。即使状态为 `completed`，命令仍可能以非零状态退出，需另查 [`JobView.exitCode`][job-view] |
| [子智能体结束][subagent]、[工作流结束][workflow] | 直接事件 `subagent/end` 携带 `stopReason`，顶层工作流写入 `tool-workflow/run-end` | 默认汇总到主会话。子会话如有需要人处理的请求，仍单独提醒 |
| [交付文件或产生改动][deliverables] | 会话记录 `deliverables/presented`、`workspace/changes` | 合并进本轮结果，可显示文件数量 |

还可以观察 [会话记录清单][catalog] 中的 `turn/start`、`step/start`、`step/end`、`tool/call`、`tool/result`、`llm/retry`、`compaction/start`、`compaction/end`、`todo/write` 等。它们适合记录进度，默认不响铃。

## 如何判断开发者真的需要回来

### 等待操作

- **带 Web 界面的配置**优先只读订阅 [`ctx.uiSession.pendingInteractions`][pending]，用 `subscribe` 和 `getSnapshot` 比较每个会话的卡片。每个会话只返回当前优先级最高的一张。按 `sessionId + key` 去重，排除 [`review` 已有值的只读回看卡片][card]。需要其他状态时可订阅 [`ctx.uiSession.sessionStatus`][status] 的 `pendingInteraction`、`running` 等字段。
- **仅宿主插件**可以观察上述两个请求事件。它们采用 [waterfall 分发][events]，前面的应答者可能提前接管。观察器需要在应答者之前注册，调用一次 `next()` 并原样传回结果。通知异步发送，失败也不能影响应答。若请求已撤回或很快被自动处理，取消待发提醒。
- **审批审计记录**可按 `id` 配对 `approval/asked` 和 `approval/decided`。[`never` 策略也会先写入 asked 再自动拒绝][approval]，单看 asked 容易误报。
- **计时提问**的 `wait.timed = true` 表示有前台等待窗口。超时后智能体可继续工作，问题仍可补答。此时只提示「有问题可补答」，不要反复催促。普通回复中用文字提出的问题没有可靠的结构化等待标记。

### 查看结果

1. 按会话记录最新轮次及结束原因。可用 [`agent/status`][loop] 的 `idle` 辅助判断，短暂等待后若又开始下一轮，取消普通结束提醒。[`turn/end` 也可能来自没有执行任何步骤的空轮次][loop]。
2. [目标仍在自动续跑][driver]时抑制普通完成提示。目标本轮已完成或受阻时，优先保留目标通知。后台任务与子智能体分别跟踪，不把它们的结束当成主任务完成。
3. 用户主动取消的 `aborted` 默认静默。`interrupted` 和 `forked` 是恢复或分叉时的记录，不补发实时成功提示。界面上的 `completionUnread` 还可能来自手动标记、失败或取消，不能单独证明成功。
4. 同一个请求或结果只选一个来源发送。开发者正在查看对应会话时可静音，后台会话仍提醒。Windows 通知默认只显示项目、会话和动作摘要，避免展示完整命令、问题或代码。

## 实现前值得验证的场景

- 自动拒绝不响，真实审批只响一次，撤回后不再提醒。并发两个请求时，第二张卡片出现后仍能提醒。
- 计划审阅与普通提问使用不同文案。计时问题超时、补答、回看均不重复响铃。
- 一次 Goal 连续执行多轮，最终只收到一次目标结果。后台测试晚于主会话结束时，仍能收到失败通知。
- 在实际运行方式下验证 Windows 原生宿主、WSL 或远程宿主与本机桌面的连接方式，并检查多窗口、重连和系统提示音是否导致重复响铃。

[release]: https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.2
[hooks]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/experimental/hooks-claude-code/README.zh.md#L175
[events]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/docs/user/develop/framework/events.zh.md
[approval]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/interaction/user-approval/src/index.ts#L243-L315
[cua]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/computer-use/cua/src/client/ApplicationApproval.tsx#L10-L17
[questions]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/docs/subsystems/user-questions.zh.md
[plan]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/plan/plan-mode/src/index.ts#L350-L381
[goal]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/goal/goal/src/domain.ts
[turn]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/core/session/src/types.ts#L201-L233
[jobs]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/docs/subsystems/jobs.zh.md
[job-view]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/jobs/jobs/src/view.ts#L72-L90
[subagent]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/subagent/subagent/src/types.ts#L100-L132
[workflow]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/docs/subsystems/workflow.zh.md
[deliverables]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/docs/subsystems/deliverables.zh.md
[catalog]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/core/session/src/known-event-types.ts
[pending]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/client/ui-session/src/client/index.ts#L284-L294
[card]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/client/ui-user-questions/src/client/contract/slots.ts#L227-L252
[status]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/client/ui-session-status/README.zh.md
[loop]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/core/agent-loop/src/agent.ts
[driver]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/goal/goal-round-driver/src/index.ts

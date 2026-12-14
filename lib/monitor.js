function projectName(session) {
  return session?.header.cwd?.split(/[/\\]/).filter(Boolean).at(-1)?.slice(0, 64);
}
function monitor(ctx, send) {
  const activity = /* @__PURE__ */ new Map();
  const waiting = /* @__PURE__ */ new Map();
  async function observe(request, next, category, text) {
    const session = request.agent?.session;
    const timer = setTimeout(() => {
      waiting.delete(timer);
      if (!request.signal?.aborted) send({ category, text, project: projectName(session) });
    }, 500);
    waiting.set(timer, session);
    try {
      return await next();
    } finally {
      clearTimeout(timer);
      waiting.delete(timer);
    }
  }
  ctx.on("approval/request", (request, next) => observe(request, next, "approval", "\u6709\u64CD\u4F5C\u9700\u8981\u4F60\u6388\u6743"), { prepend: true });
  ctx.on("user-questions/request", (request, next) => {
    const kind = request.questions[0]?.intent?.kind;
    if (kind === "plan-review") return observe(request, next, "approval", "\u6709\u8BA1\u5212\u7B49\u5F85\u4F60\u5BA1\u9605");
    if (kind === "approval") return observe(request, next, "approval", "\u6709\u64CD\u4F5C\u9700\u8981\u4F60\u6388\u6743");
    return observe(request, next, "question", "\u6709\u95EE\u9898\u7B49\u5F85\u4F60\u56DE\u7B54");
  }, { prepend: true });
  ctx.on("session/event", (session, event) => {
    if (session.header.origin === "subagent") return;
    if (event.type === "turn/start" || event.type === "goal/change") {
      if (!activity.has(session)) activity.set(session, {});
    }
    const state = activity.get(session);
    if (!state) return;
    const report = (category, text) => send({ category, text, project: projectName(session) });
    switch (event.type) {
      case "turn/start":
        clearTimeout(state.timer);
        state.turn = event.data.turn;
        state.replied = state.completed = state.goalReported = false;
        break;
      case "user/message":
        if (event.data.source.kind === "goal") state.activeGoal = true;
        break;
      case "assistant/message":
        if (state.turn === event.data.turn && !event.data.interrupted) state.replied = true;
        break;
      case "goal/change": {
        clearTimeout(state.timer);
        state.completed = false;
        state.activeGoal = event.data.goal?.phase === "active";
        const { operation } = event.data;
        if (operation === "complete" || operation === "block") {
          state.goalReported = true;
          if (operation === "complete") report("success", "\u76EE\u6807\u5DF2\u5B8C\u6210");
          else report("error", "\u76EE\u6807\u53D7\u963B\uFF0C\u9700\u8981\u4F60\u67E5\u770B");
        }
        break;
      }
      case "turn/end":
        if (state.turn !== event.data.turn) return;
        state.turn = void 0;
        if (["error", "aborted", "max-tokens"].includes(event.data.reason.kind)) state.activeGoal = false;
        switch (event.data.reason.kind) {
          case "completed":
            state.completed = state.replied && !state.activeGoal && !state.goalReported;
            break;
          case "error":
            report("error", "\u6267\u884C\u5931\u8D25\uFF0C\u8BF7\u67E5\u770B\u4F1A\u8BDD");
            break;
          case "blocked":
            if (!state.goalReported) report("error", "\u672C\u8F6E\u6267\u884C\u53D7\u963B");
            break;
          case "max-tokens":
            report("error", "\u672C\u8F6E\u5DF2\u8FBE\u5230\u8F93\u51FA\u4E0A\u9650");
            break;
        }
        break;
    }
  });
  ctx.on("agent/status", ({ agent: { session }, status }) => {
    const state = activity.get(session);
    if (!state) return;
    if (status === "running") clearTimeout(state.timer);
    if (status !== "idle" || !state.completed) return;
    state.completed = false;
    state.timer = setTimeout(() => {
      send({ category: "success", text: "\u672C\u8F6E\u56DE\u590D\u5DF2\u7ED3\u675F", project: projectName(session) });
    }, 800);
  });
  ctx.on("session/disposed", (session) => {
    clearTimeout(activity.get(session)?.timer);
    activity.delete(session);
    for (const [timer, owner] of waiting) {
      if (owner !== session) continue;
      clearTimeout(timer);
      waiting.delete(timer);
    }
  });
  ctx.effect(() => () => {
    for (const timer of waiting.keys()) clearTimeout(timer);
    for (const state of activity.values()) clearTimeout(state.timer);
    waiting.clear();
    activity.clear();
  }, "dsh-nudge: cancel pending reminders");
}
export {
  monitor
};

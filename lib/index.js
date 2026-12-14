import Schema from "@deepseek-ai/schemastery";
import { monitor } from "./monitor.js";
import { entryId, outputFor } from "./settings.js";
import { notifyWindows } from "./windows.js";
const name = entryId;
function toggle(description) {
  return Schema.boolean().description(description).default(true).volatile();
}
const Config = Schema.object({
  successSound: toggle("\u5B8C\u6210 \xB7 \u63D0\u793A\u97F3"),
  successToast: toggle("\u5B8C\u6210 \xB7 Windows \u901A\u77E5"),
  approvalSound: toggle("\u5BA1\u6279 \xB7 \u63D0\u793A\u97F3"),
  approvalToast: toggle("\u5BA1\u6279 \xB7 Windows \u901A\u77E5"),
  questionSound: toggle("\u63D0\u95EE \xB7 \u63D0\u793A\u97F3"),
  questionToast: toggle("\u63D0\u95EE \xB7 Windows \u901A\u77E5"),
  errorSound: toggle("\u5F02\u5E38 \xB7 \u63D0\u793A\u97F3"),
  errorToast: toggle("\u5F02\u5E38 \xB7 Windows \u901A\u77E5"),
  volume: Schema.number().min(0).max(100).step(1).default(60).description("\u5171\u4EAB\u63D0\u793A\u97F3\u97F3\u91CF\uFF080\u2013100\uFF09").volatile()
});
function apply(ctx, config) {
  const lifetime = new AbortController();
  ctx.effect(() => () => lifetime.abort(), "dsh-nudge: stop Windows helpers");
  monitor(ctx, (reminder) => {
    const output = outputFor(config, reminder);
    if (!output) return;
    void notifyWindows(output, lifetime.signal).catch((error) => {
      if (!lifetime.signal.aborted) ctx.logger.warn("dsh-nudge: %s", String(error));
    });
  });
}
export {
  Config,
  apply,
  name
};

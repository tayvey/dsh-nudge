import Schema from "@deepseek-ai/schemastery";
import { monitor } from "./monitor.js";
import { defaultTones, entryId, outputFor, toneIds } from "./settings.js";
import { openFeed } from "./feed.js";
const name = entryId;
const inject = ["connection"];
function toggle(description) {
  return Schema.boolean().description(description).default(true).volatile();
}
function tone(category, description) {
  return Schema.union(toneIds).description(description).default(defaultTones[category]).volatile();
}
const Config = Schema.object({
  successSound: toggle("\u5B8C\u6210 \xB7 \u63D0\u793A\u97F3"),
  successTone: tone("success", "\u5B8C\u6210 \xB7 \u97F3\u6548"),
  successToast: toggle("\u5B8C\u6210 \xB7 Windows \u901A\u77E5"),
  approvalSound: toggle("\u5BA1\u6279 \xB7 \u63D0\u793A\u97F3"),
  approvalTone: tone("approval", "\u5BA1\u6279 \xB7 \u97F3\u6548"),
  approvalToast: toggle("\u5BA1\u6279 \xB7 Windows \u901A\u77E5"),
  questionSound: toggle("\u63D0\u95EE \xB7 \u63D0\u793A\u97F3"),
  questionTone: tone("question", "\u63D0\u95EE \xB7 \u97F3\u6548"),
  questionToast: toggle("\u63D0\u95EE \xB7 Windows \u901A\u77E5"),
  errorSound: toggle("\u5F02\u5E38 \xB7 \u63D0\u793A\u97F3"),
  errorTone: tone("error", "\u5F02\u5E38 \xB7 \u97F3\u6548"),
  errorToast: toggle("\u5F02\u5E38 \xB7 Windows \u901A\u77E5"),
  volume: Schema.number().min(0).max(100).step(1).default(60).description("\u5171\u4EAB\u63D0\u793A\u97F3\u97F3\u91CF\uFF080\u2013100\uFF09").volatile()
});
function apply(ctx, config) {
  const send = openFeed(ctx);
  monitor(ctx, (reminder) => {
    const output = outputFor(config, reminder);
    if (output) send(output);
  });
}
export {
  Config,
  apply,
  inject,
  name
};

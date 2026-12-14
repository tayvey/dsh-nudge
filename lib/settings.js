const entryId = "dsh-nudge";
const reminderPath = "/api/dsh-nudge/reminders";
const toneIds = ["soft", "wood", "rise", "fall", "drop", "harp", "classic"];
const toneLabels = {
  soft: "\u8F7B\u67D4\u53CC\u97F3",
  wood: "\u6728\u8D28\u53CC\u54CD",
  rise: "\u8F7B\u5FEB\u4E0A\u626C",
  fall: "\u4F4E\u97F3\u4E0B\u884C",
  drop: "\u6C34\u6EF4",
  harp: "\u4E09\u97F3\u8F7B\u62E8",
  classic: "\u539F\u7248\u5355\u97F3"
};
const categories = [
  { id: "success", label: "\u5B8C\u6210", hint: "\u672C\u8F6E\u56DE\u590D\u7ED3\u675F\u6216\u76EE\u6807\u5B8C\u6210" },
  { id: "approval", label: "\u5BA1\u6279", hint: "\u9700\u8981\u6388\u6743\u6216\u5BA1\u9605\u8BA1\u5212" },
  { id: "question", label: "\u63D0\u95EE", hint: "\u9700\u8981\u56DE\u7B54\u95EE\u9898\u6216\u9009\u62E9\u9009\u9879" },
  { id: "error", label: "\u5F02\u5E38", hint: "\u6267\u884C\u5931\u8D25\u3001\u53D7\u963B\u6216\u8FBE\u5230\u8F93\u51FA\u4E0A\u9650" }
];
const defaultTones = {
  success: "soft",
  approval: "wood",
  question: "rise",
  error: "fall"
};
function outputFor(config, reminder) {
  const { category, project, text } = reminder;
  const volume = config[`${category}Sound`].get() ? config.volume.get() : 0;
  const sound = volume > 0 ? { volume, tone: config[`${category}Tone`].get() } : { volume };
  if (!config[`${category}Toast`].get()) return volume > 0 ? sound : void 0;
  const title = project ? "dsh \xB7 " + project : "dsh";
  return { ...sound, toast: { title, body: text } };
}
export {
  categories,
  defaultTones,
  entryId,
  outputFor,
  reminderPath,
  toneIds,
  toneLabels
};

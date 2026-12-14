const entryId = "dsh-nudge";
const reminderPath = "/api/dsh-nudge/reminders";
const categories = [
  { id: "success", label: "\u5B8C\u6210", hint: "\u672C\u8F6E\u56DE\u590D\u7ED3\u675F\u6216\u76EE\u6807\u5B8C\u6210" },
  { id: "approval", label: "\u5BA1\u6279", hint: "\u9700\u8981\u6388\u6743\u6216\u5BA1\u9605\u8BA1\u5212" },
  { id: "question", label: "\u63D0\u95EE", hint: "\u9700\u8981\u56DE\u7B54\u95EE\u9898\u6216\u9009\u62E9\u9009\u9879" },
  { id: "error", label: "\u5F02\u5E38", hint: "\u6267\u884C\u5931\u8D25\u3001\u53D7\u963B\u6216\u8FBE\u5230\u8F93\u51FA\u4E0A\u9650" }
];
function outputFor(config, reminder) {
  const { category, project, text } = reminder;
  const volume = config[`${category}Sound`].get() ? config.volume.get() : 0;
  if (!config[`${category}Toast`].get()) return volume > 0 ? { volume } : void 0;
  const title = project ? "dsh \xB7 " + project : "dsh";
  return { volume, toast: { title, body: text } };
}
export {
  categories,
  entryId,
  outputFor,
  reminderPath
};

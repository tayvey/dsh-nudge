window.__ModuleLoader__.load({ id: "dsh-nudge", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var React = __toESM(require("react"), 1);

// src/settings.ts
var entryId = "dsh-nudge";
var reminderPath = "/api/dsh-nudge/reminders";
var categories = [
  { id: "success", label: "\u5B8C\u6210", hint: "\u672C\u8F6E\u56DE\u590D\u7ED3\u675F\u6216\u76EE\u6807\u5B8C\u6210" },
  { id: "approval", label: "\u5BA1\u6279", hint: "\u9700\u8981\u6388\u6743\u6216\u5BA1\u9605\u8BA1\u5212" },
  { id: "question", label: "\u63D0\u95EE", hint: "\u9700\u8981\u56DE\u7B54\u95EE\u9898\u6216\u9009\u62E9\u9009\u9879" },
  { id: "error", label: "\u5F02\u5E38", hint: "\u6267\u884C\u5931\u8D25\u3001\u53D7\u963B\u6216\u8FBE\u5230\u8F93\u51FA\u4E0A\u9650" }
];

// src/delivery.ts
var toastHelp = "\u8BF7\u68C0\u67E5 Windows \u4E2D DSH NEXT \u7684\u901A\u77E5\u6A2A\u5E45\u6743\u9650\u548C\u514D\u6253\u6270\u8BBE\u7F6E\u3002";
function createChime(audio) {
  const rate = 22050;
  const buffer = audio.createBuffer(1, Math.round(rate * 0.45), rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const envelope = Math.min(1, t / 8e-3, (samples.length - 1 - i) / 440) * Math.exp(-8 * t);
    const phase = 2 * Math.PI * 880 * t;
    samples[i] = envelope * (0.8 * Math.sin(phase) + 0.2 * Math.sin(1.5 * phase)) * 0.8;
  }
  return buffer;
}
function createDelivery() {
  const desktop = window.location.protocol === "dsh-app:";
  let audio;
  let chime;
  let resuming;
  let disposed = false;
  let status = {};
  const subscribers = /* @__PURE__ */ new Set();
  const notifications = /* @__PURE__ */ new Set();
  function report(channel, message) {
    if (disposed || status[channel] === message) return;
    status = { ...status, [channel]: message };
    for (const update of subscribers) update();
  }
  async function play(volume, preview = false) {
    if (disposed || volume <= 0) return;
    try {
      audio ??= new window.AudioContext();
      if (audio.state === "suspended") {
        if (resuming && !preview) return;
        report("sound", "\u8BF7\u70B9\u51FB\u300C\u8BD5\u542C\u300D\u542F\u7528\u63D0\u793A\u97F3\u3002");
        const start = performance.now();
        const attempt = audio.resume();
        resuming = attempt;
        try {
          await attempt;
          if (disposed || attempt !== resuming) return;
          report("sound");
          if (performance.now() - start > 1500) return;
        } finally {
          if (resuming === attempt) resuming = void 0;
        }
      }
      if (audio.state !== "running") throw new Error("audio unavailable");
      chime ??= createChime(audio);
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      gain.gain.value = Math.min(volume, 100) / 100;
      source.buffer = chime;
      source.connect(gain);
      gain.connect(audio.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      report("sound");
    } catch {
      report("sound", "\u63D0\u793A\u97F3\u64AD\u653E\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u97F3\u9891\u8BBE\u5907\u548C\u5E94\u7528\u97F3\u91CF\u3002");
    }
  }
  async function show(toast, preview = false) {
    if (disposed) return;
    const NativeNotification = window.Notification;
    if (!NativeNotification) return report("toast", "\u5F53\u524D\u7A97\u53E3\u4E0D\u652F\u6301\u7CFB\u7EDF\u901A\u77E5\u3002");
    try {
      let permission = NativeNotification.permission;
      if (permission === "default" && (preview || desktop)) {
        permission = await NativeNotification.requestPermission();
      }
      if (disposed) return;
      if (permission === "default") return report("toast", "\u8BF7\u70B9\u51FB\u300C\u6D4B\u8BD5\u901A\u77E5\u300D\u5E76\u5141\u8BB8\u53D1\u9001\u901A\u77E5\u3002");
      if (permission !== "granted") return report("toast", "\u5F53\u524D\u7A97\u53E3\u672A\u83B7\u901A\u77E5\u6743\u9650\u3002" + toastHelp);
      const notification = new NativeNotification(toast.title, { body: toast.body, silent: true });
      notifications.add(notification);
      if (preview) notification.onshow = () => report("toast", "\u7CFB\u7EDF\u5DF2\u63A5\u6536\u6D4B\u8BD5\u901A\u77E5\u3002\u82E5\u672A\u770B\u5230\u6A2A\u5E45\uFF0C" + toastHelp);
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      notification.onclose = () => notifications.delete(notification);
      notification.onerror = () => {
        notifications.delete(notification);
        report("toast", "\u7CFB\u7EDF\u672A\u80FD\u663E\u793A\u901A\u77E5\u3002" + toastHelp);
      };
      report("toast", preview ? "\u5DF2\u8BF7\u6C42\u53D1\u9001\u6D4B\u8BD5\u901A\u77E5\u3002\u82E5\u672A\u51FA\u73B0\uFF0C" + toastHelp : void 0);
    } catch {
      report("toast", "\u53D1\u9001\u901A\u77E5\u5931\u8D25\u3002" + toastHelp);
    }
  }
  function deliver(output) {
    if (output.toast) void show(output.toast);
    if (output.volume > 0) void play(output.volume);
  }
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let retry;
  let delay = 1e3;
  async function connect() {
    try {
      const url = new URL(reminderPath.slice(1), document.baseURI);
      if (desktop) url.searchParams.set("desktop", "1");
      const response = await window.fetch(url, { signal, cache: "no-store", mode: "same-origin" });
      if (response.status === 403) return report("connection", "\u4EC5\u4F1A\u8BDD\u6240\u6709\u8005\u53EF\u4EE5\u63A5\u6536\u4EFB\u52A1\u63D0\u9192\u3002");
      if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
        throw new Error("reminder feed unavailable");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      try {
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (signal.aborted || done) break;
          delay = 1e3;
          report("connection");
          const lines = (pending + value).split("\n");
          pending = lines.pop();
          for (const line of lines) {
            if (line) deliver(JSON.parse(line));
          }
        }
      } finally {
        await reader.cancel().catch(() => {
        });
      }
    } catch {
    }
    if (signal.aborted) return;
    report("connection", "\u4EFB\u52A1\u63D0\u9192\u8FDE\u63A5\u5DF2\u65AD\u5F00\uFF0C\u6B63\u5728\u91CD\u8FDE\u3002");
    retry = window.setTimeout(connect, delay);
    delay = Math.min(15e3, 2 * delay);
  }
  return {
    start() {
      void connect();
      return () => {
        disposed = true;
        lifetime.abort();
        window.clearTimeout(retry);
        for (const notification of notifications) notification.close();
        notifications.clear();
        if (audio) void audio.close().catch(() => {
        });
      };
    },
    getSnapshot: () => status,
    subscribe(update) {
      subscribers.add(update);
      return () => subscribers.delete(update);
    },
    previewSound: (volume) => play(volume, true),
    testToast: () => show({ title: "dsh \xB7 \u4EFB\u52A1\u63D0\u9192", body: "\u8FD9\u662F\u4E00\u6761\u6D4B\u8BD5\u901A\u77E5\u3002" }, true)
  };
}

// src/client.tsx
var secondary = "var(--dsw-alias-label-secondary, currentColor)";
var border = "1px solid var(--dsw-alias-border-l2, #8883)";
var card = {
  border: "1px solid var(--dsw-alias-settings-card-stroke, #8883)",
  borderRadius: "var(--dsw-radius-xl, 14px)",
  background: "var(--dsw-alias-settings-card-fill, transparent)",
  padding: "0 16px"
};
var muted = { fontSize: 12, lineHeight: "20px", color: secondary };
var accent = "var(--dsw-alias-accent-primary, #3569df)";
var sectionTitle = "\u4EFB\u52A1\u63D0\u9192";
var action = {
  font: "inherit",
  fontSize: 13,
  color: "inherit",
  border,
  padding: "4px 10px",
  borderRadius: 8,
  background: "transparent",
  cursor: "pointer"
};
function Bell({ size, active }) {
  return /* @__PURE__ */ React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: active ? 2 : 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true"
    },
    /* @__PURE__ */ React.createElement("path", { d: "M12 2v2m-7 7a7 7 0 0 1 14 0c0 3 1 4.2 2 5.5a1 1 0 0 1-.8 1.5H3.8a1 1 0 0 1-.8-1.5C4 15.2 5 14 5 11Z" }),
    /* @__PURE__ */ React.createElement("path", { d: "M9.8 21a3 3 0 0 0 4.4 0" })
  );
}
function Switch({ label, checked, disabled, onToggle }) {
  return /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-label": label,
      "aria-checked": checked,
      disabled,
      onClick: onToggle,
      style: {
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        width: 36,
        height: 21,
        padding: 3,
        borderRadius: 12,
        border: 0,
        background: checked ? accent : "rgba(128,128,128,.5)",
        verticalAlign: "middle"
      }
    },
    /* @__PURE__ */ React.createElement("span", { style: {
      display: "block",
      width: 15,
      height: 15,
      borderRadius: "50%",
      background: "white",
      transform: checked ? "translateX(15px)" : "none"
    } })
  );
}
function SettingsPage({ form, delivery }) {
  const messages = React.useSyncExternalStore(delivery.subscribe, delivery.getSnapshot);
  const subscribe = React.useCallback((notify) => form.subscribe(notify), [form]);
  const snapshot = React.useSyncExternalStore(subscribe, () => form.getSnapshot());
  const [draft, setDraft] = React.useState({});
  const [failed, setFailed] = React.useState(false);
  const pendingVolume = React.useRef(void 0);
  const timer = React.useRef(void 0);
  const save = React.useCallback(async (key, value) => {
    setFailed(false);
    try {
      if (!await form.set(key, value)) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setDraft((current) => {
        if (current[key] !== value) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }, [form]);
  const flushVolume = React.useCallback(() => {
    clearTimeout(timer.current);
    const volume = pendingVolume.current;
    pendingVolume.current = void 0;
    if (volume !== void 0) void save("volume", volume);
  }, [save]);
  React.useEffect(() => flushVolume, [flushVolume]);
  if (snapshot.status !== "ready" || !snapshot.value) {
    return /* @__PURE__ */ React.createElement("p", { role: "status" }, snapshot.status === "loading" ? "\u6B63\u5728\u8BFB\u53D6\u63D0\u9192\u8BBE\u7F6E\u2026" : "\u5F53\u524D\u914D\u7F6E\u672A\u63D0\u4F9B\u63D0\u9192\u8BBE\u7F6E\u3002");
  }
  const settings = { ...snapshot.value, ...draft };
  const readOnly = !snapshot.writable;
  function toggle(key) {
    const value = !settings[key];
    setDraft((current) => ({ ...current, [key]: value }));
    void save(key, value);
  }
  return /* @__PURE__ */ React.createElement("section", { style: {
    padding: "8px 0",
    minWidth: 0,
    fontSize: 14,
    color: "var(--dsw-alias-label-primary, inherit)"
  } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("h2", { style: { margin: "0 auto 0 0", fontSize: 18, fontWeight: 500 } }, sectionTitle), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      disabled: settings.volume === 0,
      style: { ...action, opacity: settings.volume ? 1 : 0.5, cursor: settings.volume ? "pointer" : "default" },
      onClick: () => void delivery.previewSound(settings.volume)
    },
    "\u8BD5\u542C"
  ), /* @__PURE__ */ React.createElement("button", { type: "button", style: action, onClick: () => void delivery.testToast() }, "\u6D4B\u8BD5\u901A\u77E5")), /* @__PURE__ */ React.createElement("div", { role: "status", style: muted }, Object.entries(messages).map(([key, message]) => message && /* @__PURE__ */ React.createElement("div", { key, style: { marginBottom: 10 } }, message))), /* @__PURE__ */ React.createElement("div", { style: card }, /* @__PURE__ */ React.createElement("table", { "aria-label": "\u5404\u7C7B\u63D0\u9192\u65B9\u5F0F", style: {
    borderCollapse: "collapse",
    width: "100%",
    color: "inherit",
    fontSize: "inherit",
    tableLayout: "fixed"
  } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { ...muted, height: 42 } }, /* @__PURE__ */ React.createElement("th", { scope: "col", style: { textAlign: "left", fontWeight: 500 } }, "\u63D0\u9192\u7C7B\u578B"), /* @__PURE__ */ React.createElement("th", { scope: "col", style: { width: "22%", fontWeight: 500 } }, "\u63D0\u793A\u97F3"), /* @__PURE__ */ React.createElement("th", { scope: "col", style: { width: "26%", fontWeight: 500 } }, "Windows \u901A\u77E5"))), /* @__PURE__ */ React.createElement("tbody", null, categories.map(({ id, label, hint }) => /* @__PURE__ */ React.createElement("tr", { key: id, style: { borderTop: border } }, /* @__PURE__ */ React.createElement("th", { scope: "row", style: { padding: "13px 0", textAlign: "left", fontWeight: 500 } }, label, /* @__PURE__ */ React.createElement("div", { style: { ...muted, marginTop: 3, fontWeight: 400 } }, hint)), ["Sound", "Toast"].map((channel) => {
    const key = `${id}${channel}`;
    return /* @__PURE__ */ React.createElement("td", { key, style: { textAlign: "center" } }, /* @__PURE__ */ React.createElement(
      Switch,
      {
        label: label + (channel === "Sound" ? "\u63D0\u793A\u97F3" : " Windows \u901A\u77E5"),
        checked: settings[key],
        disabled: readOnly || draft[key] !== void 0,
        onToggle: () => toggle(key)
      }
    ));
  })))))), /* @__PURE__ */ React.createElement("div", { style: { ...card, marginTop: 20, padding: 16 } }, /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 14 } }, /* @__PURE__ */ React.createElement("span", null, "\u63D0\u793A\u97F3\u97F3\u91CF"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "range",
      min: 0,
      max: 100,
      step: 1,
      value: settings.volume,
      disabled: readOnly,
      "aria-label": "\u63D0\u793A\u97F3\u97F3\u91CF",
      "aria-valuetext": settings.volume + "%",
      style: { flex: 1, minWidth: 0, accentColor: accent },
      onChange: (event) => {
        const volume = event.currentTarget.valueAsNumber;
        setDraft((current) => ({ ...current, volume }));
        pendingVolume.current = volume;
        clearTimeout(timer.current);
        timer.current = setTimeout(flushVolume, 200);
      },
      onPointerUp: flushVolume,
      onBlur: flushVolume,
      onKeyUp: flushVolume
    }
  ), /* @__PURE__ */ React.createElement("span", { style: { minWidth: "4ch", textAlign: "right", fontVariantNumeric: "tabular-nums" } }, settings.volume, "%")), /* @__PURE__ */ React.createElement("div", { style: { ...muted, marginTop: 8 } }, "\u56DB\u7C7B\u63D0\u9192\u5171\u7528\u540C\u4E00\u79CD\u63D0\u793A\u97F3\u3002\u8C03\u81F3 0% \u65F6\uFF0CWindows \u901A\u77E5\u4ECD\u6309\u4E0A\u65B9\u8BBE\u7F6E\u663E\u793A\u3002")), readOnly && /* @__PURE__ */ React.createElement("p", { role: "status" }, "\u5F53\u524D\u914D\u7F6E\u4E3A\u53EA\u8BFB\u3002"), failed && /* @__PURE__ */ React.createElement("p", { role: "alert" }, "\u672A\u80FD\u4FDD\u5B58\u66F4\u6539\uFF0C\u8BF7\u68C0\u67E5\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002"));
}
var inject = ["slots", "configForms"];
function apply(ctx) {
  const form = ctx.configForms.get(entryId);
  const delivery = createDelivery();
  ctx.effect(delivery.start, "dsh-nudge: client reminders");
  ctx.slots.inject("settings.section", () => ctx.slots.register({
    name: "settings.section",
    id: entryId,
    order: 65,
    label: sectionTitle
  }, () => /* @__PURE__ */ React.createElement(SettingsPage, { form, delivery })));
  ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
    name: "settings.section.icon",
    id: entryId
  }, Bell));
}
return module.exports; } });

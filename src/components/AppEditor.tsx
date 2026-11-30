import { type ReactNode, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Check } from "lucide-react";
import { createApp, fileUrl, isTauri, updateApp } from "../api";
import type {
  AppDraft,
  AppRecord,
  Bootstrap,
  NavigationBarPosition,
  NavigationBarStyle,
  Settings,
} from "../types";
import { SIZE_PRESETS } from "../types";
import { GALLERY_ICONS } from "../lib/gallery-icons";
import {
  AppIcon,
  CollapsibleSection,
  FormGroup,
  ProgressOverlay,
  SectionLabel,
  SwitchRow,
  type ToastKind,
} from "./Common";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Notify = (message: string, kind?: ToastKind) => void;

function changedFields(settings: Settings, defaults: Settings): string[] {
  return (Object.keys(defaults) as (keyof Settings)[]).filter(
    (key) => JSON.stringify(settings[key]) !== JSON.stringify(defaults[key]),
  );
}

function hostOf(url: string): string {
  return url.replace(/^https?:\/\//i, "").split("/")[0].replace(/^www\./i, "") || url;
}

function FieldBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 px-4 py-3">
      <span className="text-[13px] leading-5 text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

const BLOCKING_GROUPS = [
  { id: "ads", title: "广告", desc: "拦截横幅、插屏和视频广告脚本" },
  { id: "trackers", title: "跟踪器", desc: "拦截统计和行为跟踪脚本" },
  { id: "cookies", title: "Cookie 提示", desc: "隐藏征求同意的弹窗" },
  { id: "china", title: "中文网站广告", desc: "补充中文网站的拦截规则" },
];

const NAV_BAR_STYLES: { id: NavigationBarStyle; label: string; desc: string }[] = [
  { id: "tab", label: "微签", desc: "静止时只剩一根 5px 细签，指针靠近才展开" },
  { id: "hot", label: "无痕", desc: "静止时完全不可见，指针进入角落热区才出现" },
  { id: "ghost", label: "幽灵", desc: "图标常驻但很淡，按页面深浅自动切换墨色或白色" },
  { id: "reveal", label: "浮现", desc: "平时隐藏，每次跳转后出现 2.4 秒再淡出" },
  { id: "classic", label: "经典", desc: "原来的深色浮动条，始终显示" },
];

const NAV_POSITION_META: Record<NavigationBarPosition, { label: string; dot: string }> = {
  top_left: { label: "左上", dot: "left-1 top-1" },
  top_right: { label: "右上", dot: "right-1 top-1" },
  bottom_left: { label: "左下", dot: "bottom-1 left-1" },
  bottom_center: { label: "底部", dot: "bottom-1 left-1/2 -translate-x-1/2" },
  bottom_right: { label: "右下", dot: "bottom-1 right-1" },
};

const NAV_POSITION_CELLS: (NavigationBarPosition | null)[] = [
  "top_left",
  null,
  "top_right",
  "bottom_left",
  "bottom_center",
  "bottom_right",
];

export function AppEditor({
  boot,
  initial,
  onSaved,
  onDirtyChange,
  notify,
}: {
  boot: Bootstrap;
  initial: { draft: AppDraft; record?: AppRecord };
  onSaved: (app: AppRecord, warnings: string[]) => void;
  onDirtyChange: (dirty: boolean) => void;
  notify: Notify;
}) {
  const [draft, setDraft] = useState<AppDraft>(initial.draft);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const record = initial.record;
  const mac = boot.platform === "macos";
  const navStyle =
    NAV_BAR_STYLES.find((item) => item.id === draft.settings.navigationBarStyle) ??
    NAV_BAR_STYLES[0];

  useEffect(() => {
    const snapshot = (value: AppDraft) =>
      JSON.stringify({
        name: value.name,
        url: value.url,
        icon: value.icon ?? null,
        settings: value.settings,
        recipeId: value.recipeId ?? null,
        recipeVersion: value.recipeVersion ?? null,
      });
    onDirtyChange(snapshot(draft) !== snapshot(initial.draft));
  }, [draft, initial.draft, onDirtyChange]);

  const updateField = <K extends keyof AppDraft>(key: K, value: AppDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value } as Settings,
    }));
  };

  const toggleBlocking = (id: string, on: boolean) => {
    setDraft((current) => {
      const set = new Set(current.settings.contentBlocking);
      if (on) set.add(id);
      else set.delete(id);
      return { ...current, settings: { ...current.settings, contentBlocking: Array.from(set) } };
    });
  };

  const numberSetter =
    (key: keyof Settings) => (event: React.ChangeEvent<HTMLInputElement>) =>
      updateSetting(key as "width", (Number(event.target.value) || 0) as never);

  const chooseIcon = async () => {
    if (!isTauri()) {
      notify("浏览器预览模式不能读取本地图片，请在桌面端里选择图标", "info");
      return;
    }
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "webp", "ico", "bmp"] }],
      });
      if (typeof path === "string") updateField("icon", path);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const chooseDownloadDir = async () => {
    if (!isTauri()) {
      notify("浏览器预览模式不能选择文件夹", "info");
      return;
    }
    try {
      const path = await open({ directory: true, multiple: false });
      if (typeof path === "string") updateSetting("downloadDir", path);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const focusBasics = () => {
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => document.getElementById("app-name")?.focus(), 300);
  };

  const save = async (replace = false, rename = false) => {
    const name = draft.name.trim();
    if (!name) {
      notify("请填写应用名称", "error");
      focusBasics();
      return;
    }
    if (!draft.url.trim()) {
      notify("请填写网页地址", "error");
      window.setTimeout(() => document.getElementById("app-url")?.focus(), 300);
      return;
    }
    setSaving(true);
    const payload: AppDraft = {
      ...draft,
      name,
      url: draft.url.trim(),
      customizedFields: changedFields(draft.settings, boot.defaultSettings),
    };
    try {
      const result =
        record && !replace && !rename
          ? await updateApp(record.id, payload)
          : await createApp(payload, replace, rename);
      const warning = result.warnings[0];
      if (warning) {
        notify(
          result.warnings.length > 1
            ? `${warning}（另有 ${result.warnings.length - 1} 条提示）`
            : warning,
          "info",
        );
      } else {
        notify(record ? `已保存 ${result.app.name}` : `${result.app.name} 已创建`);
      }
      onSaved(result.app, result.warnings);
    } catch (error) {
      const message = String(error);
      if (message === "APP_EXISTS") {
        setConflict(true);
      } else {
        notify(message, "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const recipe = draft.recipeId ? boot.gallery.find((item) => item.id === draft.recipeId) : undefined;
  const previewSrc = draft.icon
    ? recipe && draft.icon === recipe.icon
      ? GALLERY_ICONS[recipe.id] ?? fileUrl(draft.icon)
      : fileUrl(draft.icon)
    : "";
  const preset = SIZE_PRESETS.find(
    (item) => item.width === draft.settings.width && item.height === draft.settings.height,
  );
  const urlOk = /^https?:\/\/[^\s]+\.[^\s]+/i.test(draft.url.trim());
  const iconSource = draft.recipeId
    ? "来自精选"
    : draft.icon
      ? draft.icon.startsWith("http")
        ? "来自网站"
        : "本地图片"
      : "自动生成";

  return (
    <>
      <header className="sticky top-0 z-20 -mx-8 mb-1 flex flex-wrap items-center gap-4 bg-background px-8 pb-4 pt-3">
        <AppIcon name={draft.name || "Pake"} radius={24} size={96} src={previewSrc} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-[28px] font-bold leading-tight tracking-tight text-foreground">
            {draft.name.trim() || "未命名应用"}
          </h2>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {draft.url.trim() ? hostOf(draft.url) : "还没有填写网址"}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Button className="h-10 px-5 sm:h-10" disabled={saving} onClick={() => save()}>
            {record ? "保存并重新生成" : "创建应用"}
          </Button>
          <span className="text-[11px] leading-4 text-muted-foreground">
            {record ? "保存后会重新生成，登录状态保留" : "应用会装进开始菜单"}
          </span>
        </div>
      </header>

      <SectionLabel>基本信息</SectionLabel>
      <FormGroup>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
          <label className="w-24 shrink-0 text-sm text-foreground" htmlFor="app-name">
            应用名称
          </label>
          <Input
            className="bg-card"
            id="app-name"
            maxLength={60}
            onChange={(event) => updateField("name", event.target.value)}
            placeholder="例如 Notion"
            value={draft.name}
          />
        </div>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
          <label className="w-24 shrink-0 text-sm text-foreground" htmlFor="app-url">
            网站地址
          </label>
          <div className="relative min-w-0 flex-1">
            <Input
              className="bg-card pr-10"
              id="app-url"
              onChange={(event) => updateField("url", event.target.value)}
              placeholder="https://app.notion.com/"
              spellCheck={false}
              value={draft.url}
            />
            {urlOk ? (
              <Check className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-emerald-600" />
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="w-24 shrink-0 text-sm text-foreground">应用图标</span>
          <AppIcon name={draft.name || "Pake"} radius={9} size={36} src={previewSrc} />
          <span className="min-w-0 flex-1 text-sm text-muted-foreground">{iconSource}</span>
          {draft.icon ? (
            <Button onClick={() => updateField("icon", null)} size="sm" variant="secondary">
              移除
            </Button>
          ) : null}
          <Button onClick={chooseIcon} size="sm" variant="secondary">
            更换…
          </Button>
        </div>
      </FormGroup>
      {draft.recipeId ? (
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          模板 {draft.recipeId}
          {draft.recipeVersion ? ` · 版本 ${draft.recipeVersion}` : ""}
        </p>
      ) : null}

      <SectionLabel>窗口</SectionLabel>
      <FormGroup>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-foreground">默认尺寸</span>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              onValueChange={(value) => {
                const next = SIZE_PRESETS.find((item) => item.label === value);
                if (!next) return;
                updateSetting("width", next.width);
                updateSetting("height", next.height);
              }}
              value={preset?.label ?? "自定义"}
            >
              <SelectTrigger
                aria-label="默认尺寸"
                className="h-9 w-28 min-w-0 bg-card sm:h-9"
                size="default"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {SIZE_PRESETS.map((item) => (
                  <SelectItem key={item.label} value={item.label}>
                    {item.label}
                  </SelectItem>
                ))}
                <SelectItem value="自定义">自定义</SelectItem>
              </SelectPopup>
            </Select>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              宽
              <Input
                aria-label="宽度"
                className="h-9 w-20 bg-card [&>input]:h-full"
                max={10000}
                min={200}
                onChange={numberSetter("width")}
                type="number"
                value={draft.settings.width}
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              高
              <Input
                aria-label="高度"
                className="h-9 w-20 bg-card [&>input]:h-full"
                max={10000}
                min={200}
                onChange={numberSetter("height")}
                type="number"
                value={draft.settings.height}
              />
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-foreground">最小尺寸</span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              宽
              <Input
                aria-label="最小宽度"
                className="h-9 w-20 bg-card [&>input]:h-full"
                min={0}
                onChange={numberSetter("minWidth")}
                type="number"
                value={draft.settings.minWidth}
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              高
              <Input
                aria-label="最小高度"
                className="h-9 w-20 bg-card [&>input]:h-full"
                min={0}
                onChange={numberSetter("minHeight")}
                type="number"
                value={draft.settings.minHeight}
              />
            </label>
            <span className="text-[11px] text-muted-foreground/80">0 表示不限制</span>
          </div>
        </div>
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-foreground">页面缩放</span>
          <div className="flex items-center gap-1.5">
            <Input
              aria-label="页面缩放百分比"
              className="h-9 w-20 bg-card [&>input]:h-full"
              max={200}
              min={50}
              onChange={numberSetter("zoom")}
              type="number"
              value={draft.settings.zoom}
            />
            <span className="text-xs text-muted-foreground">%</span>
          </div>
        </div>

        <SwitchRow
          checked={draft.settings.darkMode}
          desc="只改标题栏和边框，不改网页"
          onChange={(value) => updateSetting("darkMode", value)}
          title="深色窗口"
        />
        <SwitchRow
          checked={draft.settings.hideTitleBar}
          desc="保留网页内容，拖动区域仍在顶部"
          onChange={(value) => updateSetting("hideTitleBar", value)}
          title="隐藏标题栏"
        />
        <SwitchRow
          checked={draft.settings.hideWindowDecorations}
          desc="去掉系统边框，适合做成小工具"
          onChange={(value) => updateSetting("hideWindowDecorations", value)}
          title="隐藏窗口边框"
        />
        <SwitchRow
          checked={draft.settings.maximize}
          onChange={(value) => updateSetting("maximize", value)}
          title="启动时最大化"
        />
        <SwitchRow
          checked={draft.settings.fullscreen}
          onChange={(value) => updateSetting("fullscreen", value)}
          title="启动时全屏"
        />
        <SwitchRow
          checked={draft.settings.hideOnClose}
          desc="点击关闭后留在托盘里"
          onChange={(value) => {
            updateSetting("hideOnClose", value);
            if (value) updateSetting("showSystemTray", true);
          }}
          title="常驻后台"
        />
        <SwitchRow
          checked={draft.settings.showSystemTray}
          desc="用来显示、隐藏或退出应用"
          onChange={(value) => updateSetting("showSystemTray", value)}
          title="托盘图标"
        />
        <SwitchRow
          checked={draft.settings.navigationButtons}
          desc={
            mac
              ? "在标题栏显示前进 / 后退按钮"
              : "在页面边缘显示返回、前进和回到首页按钮"
          }
          onChange={(value) => updateSetting("navigationButtons", value)}
          title="显示导航条"
        />
        {!mac && draft.settings.navigationButtons ? (
          <>
            <div className="px-4 py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-foreground">导航条样式</span>
                <Select
                  onValueChange={(value) => {
                    const next = NAV_BAR_STYLES.find((item) => item.label === value);
                    if (next) updateSetting("navigationBarStyle", next.id);
                  }}
                  value={navStyle.label}
                >
                  <SelectTrigger
                    aria-label="导航条样式"
                    className="h-9 w-32 min-w-0 bg-card sm:h-9"
                    size="default"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {NAV_BAR_STYLES.map((item) => (
                      <SelectItem key={item.id} value={item.label}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{navStyle.desc}</p>
            </div>
            <div className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-foreground">显示位置</span>
                <span className="text-xs text-muted-foreground">距离页边 14px</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {NAV_POSITION_CELLS.map((id, index) =>
                  id ? (
                    <button
                      aria-pressed={draft.settings.navigationBarPosition === id}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors",
                        draft.settings.navigationBarPosition === id
                          ? "border-emerald-600 bg-emerald-600/[0.06] text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-accent/30",
                      )}
                      key={id}
                      onClick={() => updateSetting("navigationBarPosition", id)}
                      type="button"
                    >
                      <span className="relative h-7 w-11 rounded-[5px] border border-border/80 bg-background">
                        <span
                          className={cn(
                            "absolute size-1.5 rounded-[1px]",
                            draft.settings.navigationBarPosition === id
                              ? "bg-emerald-600"
                              : "bg-foreground/35",
                            NAV_POSITION_META[id].dot,
                          )}
                        />
                      </span>
                      <span className="text-[11px] leading-4">
                        {NAV_POSITION_META[id].label}
                      </span>
                    </button>
                  ) : (
                    <div key={`gap-${index}`} />
                  ),
                )}
              </div>
            </div>
          </>
        ) : null}
        {mac ? (
          <>
            <SwitchRow
              checked={draft.settings.transparentTitleBar}
              desc="标题栏与网页背景融合"
              onChange={(value) => updateSetting("transparentTitleBar", value)}
              title="透明标题栏"
            />
            <SwitchRow
              checked={draft.settings.hideDockIcon}
              onChange={(value) => updateSetting("hideDockIcon", value)}
              title="隐藏 Dock 图标"
            />
          </>
        ) : null}
      </FormGroup>

      <SectionLabel>广告过滤</SectionLabel>
      <FormGroup>
        {BLOCKING_GROUPS.map((group) => (
          <SwitchRow
            checked={draft.settings.contentBlocking.includes(group.id)}
            desc={group.desc}
            key={group.id}
            onChange={(value) => toggleBlocking(group.id, value)}
            title={group.title}
          />
        ))}
      </FormGroup>
      <p className="mt-2 px-1 text-xs leading-5 text-muted-foreground">
        过滤在应用自己的 WebView 内完成，离线生效，不影响系统浏览器。网站提示被拦截时，可以临时关闭对应规则组。
      </p>

      <CollapsibleSection summary="登录时打开、无痕浏览、多窗口和代码" title="高级">
        <FormGroup>
          <SwitchRow
            checked={draft.settings.launchAtLogin}
            desc="登录 Windows 后自动启动"
            onChange={(value) => updateSetting("launchAtLogin", value)}
            title="登录时打开"
          />
          <SwitchRow
            checked={draft.settings.multiWindow}
            desc="再次打开应用时开一个新窗口"
            onChange={(value) => updateSetting("multiWindow", value)}
            title="多窗口"
          />
          <SwitchRow
            checked={draft.settings.newWindow}
            desc="适合登录弹窗和外部链接"
            onChange={(value) => updateSetting("newWindow", value)}
            title="链接在新窗口打开"
          />
          <SwitchRow
            checked={draft.settings.alwaysOnTop}
            onChange={(value) => updateSetting("alwaysOnTop", value)}
            title="始终置顶"
          />
          <SwitchRow
            checked={draft.settings.incognito}
            desc="不保存 Cookie、登录状态和浏览记录"
            onChange={(value) => updateSetting("incognito", value)}
            title="无痕浏览"
          />
          <SwitchRow
            checked={draft.settings.startToTray}
            desc="打开时不弹出窗口"
            onChange={(value) => {
              updateSetting("startToTray", value);
              if (value) updateSetting("showSystemTray", true);
            }}
            title="启动到托盘"
          />
          <SwitchRow
            checked={draft.settings.enableFind}
            desc="按 Ctrl+F 搜索网页"
            onChange={(value) => updateSetting("enableFind", value)}
            title="页内查找"
          />
          <SwitchRow
            checked={draft.settings.passwordAutosave}
            desc="下次打开自动填充"
            onChange={(value) => updateSetting("passwordAutosave", value)}
            title="自动保存密码"
          />
          <SwitchRow
            checked={draft.settings.restoreLastUrl}
            desc="重新打开时回到上次停留的页面"
            onChange={(value) => updateSetting("restoreLastUrl", value)}
            title="记住上次地址"
          />
          <SwitchRow
            checked={draft.settings.multiInstance}
            desc="默认再次打开会切换到已有窗口"
            onChange={(value) => updateSetting("multiInstance", value)}
            title="允许多个实例"
          />
          <SwitchRow
            checked={draft.settings.disabledWebShortcuts}
            desc="避免网页拦截 Ctrl+C、Ctrl+R 等快捷键"
            onChange={(value) => updateSetting("disabledWebShortcuts", value)}
            title="禁用网页快捷键"
          />
          <SwitchRow
            checked={draft.settings.enableWasm}
            onChange={(value) => updateSetting("enableWasm", value)}
            title="启用 WebAssembly"
          />
          <SwitchRow
            checked={draft.settings.forceInternalNavigation}
            onChange={(value) => updateSetting("forceInternalNavigation", value)}
            title="内部链接强制留在应用内"
          />
          <SwitchRow
            checked={draft.settings.ignoreCertificateErrors}
            desc="仅用于自建的内网服务"
            onChange={(value) => updateSetting("ignoreCertificateErrors", value)}
            title="忽略证书错误"
          />
          <SwitchRow
            checked={draft.settings.basicAuth}
            desc="需要在运行时环境里配置账号密码"
            onChange={(value) => updateSetting("basicAuth", value)}
            title="HTTP Basic Auth"
          />

          <FieldBlock label="全局快捷键">
            <Input
              className="bg-card"
              onChange={(event) => updateSetting("activationShortcut", event.target.value)}
              placeholder="例如 CommandOrControl+Shift+P"
              spellCheck={false}
              value={draft.settings.activationShortcut}
            />
          </FieldBlock>
          <FieldBlock label="代理">
            <Input
              className="bg-card"
              onChange={(event) => updateSetting("proxyUrl", event.target.value)}
              placeholder="例如 http://127.0.0.1:7890"
              spellCheck={false}
              value={draft.settings.proxyUrl}
            />
          </FieldBlock>
          <FieldBlock label="User Agent">
            <Input
              className="bg-card"
              onChange={(event) => updateSetting("userAgent", event.target.value)}
              placeholder="留空使用 Chrome 的 User Agent"
              spellCheck={false}
              value={draft.settings.userAgent}
            />
          </FieldBlock>
          <FieldBlock label="内部链接正则">
            <Input
              className="bg-card"
              onChange={(event) => updateSetting("internalUrlRegex", event.target.value)}
              placeholder="符合规则的链接留在应用内浏览"
              spellCheck={false}
              value={draft.settings.internalUrlRegex}
            />
          </FieldBlock>
          <FieldBlock label="下载目录">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  className="bg-card"
                  onChange={(event) => updateSetting("downloadDir", event.target.value)}
                  placeholder="留空使用系统默认下载目录"
                  spellCheck={false}
                  value={draft.settings.downloadDir}
                />
              </div>
              <Button onClick={chooseDownloadDir} size="sm" type="button" variant="secondary">
                选择
              </Button>
            </div>
          </FieldBlock>
          <FieldBlock label="注入 CSS">
            <Textarea
              className="bg-card [&>textarea]:min-h-28 [&>textarea]:resize-none [&>textarea]:font-mono [&>textarea]:text-xs"
              onChange={(event) => updateSetting("customCss", event.target.value)}
              placeholder="/* 自定义样式 */"
              spellCheck={false}
              value={draft.settings.customCss}
            />
          </FieldBlock>
          <FieldBlock label="注入 JavaScript">
            <Textarea
              className="bg-card [&>textarea]:min-h-28 [&>textarea]:resize-none [&>textarea]:font-mono [&>textarea]:text-xs"
              onChange={(event) => updateSetting("customJs", event.target.value)}
              placeholder="// 自定义脚本"
              spellCheck={false}
              value={draft.settings.customJs}
            />
          </FieldBlock>
        </FormGroup>
      </CollapsibleSection>

      {record ? (
        <p className="mt-6 truncate px-1 text-xs text-muted-foreground">
          标识 {record.identifier} · 运行时 {record.runtimeVersion} · {record.installDir}
        </p>
      ) : (
        <p className="mt-6 px-1 text-xs text-muted-foreground">
          应用会安装到用户目录，并创建开始菜单快捷方式
        </p>
      )}

      {saving ? (
        <ProgressOverlay
          note="复制运行时、写入配置并生成图标…"
          title={record ? "正在重新生成应用" : "正在生成应用"}
        />
      ) : null}

      <Dialog onOpenChange={setConflict} open={conflict}>
        <DialogPopup className="max-w-md">
          <DialogHeader>
            <DialogTitle>已经有一个同名应用</DialogTitle>
            <DialogDescription>选择一个处理方式，继续创建。</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <p className="text-sm leading-6 text-muted-foreground">
              应用目录里已经有叫「{draft.name.trim()}」的应用。替换会沿用原来的标识，登录状态和浏览数据会保留；
              保留两个会自动改名为「{draft.name.trim()} 2」。
            </p>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>取消</DialogClose>
            <Button onClick={() => save(false, true)} variant="outline">
              保留两个
            </Button>
            <Button onClick={() => save(true, false)}>替换原应用</Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </>
  );
}

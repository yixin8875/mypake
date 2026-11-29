import { useCallback, useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink, Info } from "lucide-react";
import { bootstrap, fetchSiteInfo, isTauri, openAppsFolder, savePrefs } from "./api";
import { checkForUpdate, installUpdate, restartApp, type UpdateInfo } from "./lib/updates";
import {
  DEFAULT_UI_PREFS,
  type AppDraft,
  type AppRecord,
  type Bootstrap,
  type GalleryApp,
  type Settings,
  type UiPrefs,
} from "./types";
import { AppEditor } from "./components/AppEditor";
import { AppsPage } from "./components/AppsPage";
import { ToastKind } from "./components/Common";
import { CreatePage } from "./components/CreatePage";
import { ImportFlow } from "./components/ImportFlow";
import { TopBar, type View } from "./components/TopBar";
import { UiSettingsDialog } from "./components/UiSettingsDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { ToastProvider, toastManager } from "@/components/ui/toast";

type EditorState = { draft: AppDraft; record?: AppRecord };

function hostOf(url: string): string {
  return url.replace(/^https?:\/\//i, "").split("/")[0].replace(/^www\./i, "") || url;
}

function formatBytes(value: number): string {
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

async function openExternal(url: string) {
  if (isTauri()) {
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

export default function App() {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [bootError, setBootError] = useState("");
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [view, setView] = useState<View>("create");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [exitGuard, setExitGuard] = useState<{ run: () => void } | null>(null);
  const [about, setAbout] = useState(false);
  const [appearance, setAppearance] = useState(false);
  const [prefs, setPrefs] = useState<UiPrefs>(DEFAULT_UI_PREFS);
  const [urlBusy, setUrlBusy] = useState(false);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updatePhase, setUpdatePhase] = useState<"idle" | "downloading" | "ready" | "error">("idle");
  const [updateProgress, setUpdateProgress] = useState<{ downloaded: number; total?: number }>({
    downloaded: 0,
  });
  const [updateError, setUpdateError] = useState("");
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    bootstrap()
      .then((data) => {
        setBoot(data);
        setApps(data.apps);
        setPrefs(data.prefs ?? DEFAULT_UI_PREFS);
      })
      .catch((error) => setBootError(String(error)));
  }, []);

  const notify = useCallback((message: string, kind: ToastKind = "ok") => {
    toastManager.add({
      title: message,
      type: kind === "ok" ? "success" : kind === "error" ? "error" : "info",
    });
  }, []);

  useEffect(() => {
    if (!boot) return;
    let cancelled = false;
    checkForUpdate()
      .then((found) => {
        if (!cancelled && found) setUpdate(found);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [boot]);

  const checkNow = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const found = await checkForUpdate();
      if (found) {
        setUpdate(found);
        setUpdatePhase("idle");
        setUpdateError("");
        setUpdateProgress({ downloaded: 0 });
        setUpdateOpen(true);
      } else {
        setUpdate(null);
        notify("当前已经是最新版本", "info");
      }
    } catch (error) {
      notify(`检查更新失败：${String(error)}`, "error");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const openUpdateDialog = () => {
    setUpdatePhase("idle");
    setUpdateError("");
    setUpdateProgress({ downloaded: 0 });
    setUpdateOpen(true);
  };

  const installNow = async () => {
    if (!update || updatePhase === "downloading") return;
    setUpdatePhase("downloading");
    setUpdateError("");
    setUpdateProgress({ downloaded: 0 });
    try {
      await installUpdate(update, setUpdateProgress);
      setUpdatePhase("ready");
    } catch (error) {
      setUpdatePhase("error");
      setUpdateError(String(error));
    }
  };

  const handleUpdateOpenChange = (open: boolean) => {
    if (!open && updatePhase === "downloading") return;
    setUpdateOpen(open);
  };

  const progressPercent = updateProgress.total
    ? Math.min(100, Math.round((updateProgress.downloaded / updateProgress.total) * 100))
    : 0;

  const openRecipe = (recipe: GalleryApp) => {
    if (!boot) return;
    const settings: Settings = {
      ...boot.defaultSettings,
      ...recipe.window,
      customCss: recipe.injectCss || "",
      customJs: recipe.injectJs || "",
    };
    setEditor({
      draft: {
        name: recipe.name["zh-Hans"] || recipe.name.en,
        url: recipe.url,
        icon: recipe.icon,
        settings,
        recipeId: recipe.id,
        recipeVersion: recipe.version,
        customizedFields: [],
      },
    });
  };

  const createFromUrl = async (url: string) => {
    if (!boot) return;
    setUrlBusy(true);
    try {
      const info = await fetchSiteInfo(url);
      const title = info.title.trim().slice(0, 60);
      setEditor({
        draft: {
          name: title || hostOf(url),
          url,
          icon: info.iconUrl,
          settings: { ...boot.defaultSettings },
          recipeId: null,
          recipeVersion: null,
          customizedFields: [],
        },
      });
    } catch {
      notify("没能读取网页标题，先用域名作为名称", "info");
      setEditor({
        draft: {
          name: hostOf(url),
          url,
          icon: null,
          settings: { ...boot.defaultSettings },
          recipeId: null,
          recipeVersion: null,
          customizedFields: [],
        },
      });
    } finally {
      setUrlBusy(false);
    }
  };

  const editApp = (record: AppRecord) => {
    setEditorDirty(false);
    setEditor({
      record,
      draft: {
        name: record.name,
        url: record.url,
        icon: record.iconPath || null,
        settings: record.settings,
        recipeId: record.recipeId ?? null,
        recipeVersion: record.recipeVersion ?? null,
        customizedFields: record.customizedFields ?? [],
      },
    });
  };

  const handleSaved = (app: AppRecord) => {
    setApps((current) => {
      const exists = current.some((item) => item.id === app.id);
      return exists ? current.map((item) => (item.id === app.id ? app : item)) : [...current, app];
    });
    setEditorDirty(false);
    setEditor(null);
    setView("apps");
  };

  const handleImported = (created: AppRecord[]) => {
    setApps((current) => [...current, ...created]);
    setView("apps");
  };

  const applyPrefs = (next: UiPrefs) => {
    setPrefs(next);
    savePrefs(next)
      .then((saved) => setPrefs(saved))
      .catch((error) => notify(`无法保存外观设置：${String(error)}`, "error"));
  };

  const leaveEditor = (action: () => void) => {
    const run = () => {
      setEditorDirty(false);
      setEditor(null);
      action();
    };
    if (editor && editorDirty) {
      setExitGuard({ run });
      return;
    }
    run();
  };

  const navigate = (next: View) => {
    leaveEditor(() => setView(next));
  };

  const backFromEditor = () => {
    const wasEditing = Boolean(editor?.record);
    leaveEditor(() => setView(wasEditing ? "apps" : "create"));
  };

  if (bootError) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="w-full max-w-md rounded-2xl bg-card p-8 text-center shadow-xs/5">
          <div className="mb-2 font-heading text-lg font-semibold">Pane 启动失败</div>
          <p className="break-words text-sm text-muted-foreground">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!boot) {
    return (
      <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        正在准备 Pane…
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="flex h-full flex-col overflow-hidden bg-background">
        <TopBar
          desktop={isTauri()}
          editing={Boolean(editor)}
          onAbout={() => setAbout(true)}
          onAppearance={() => setAppearance(true)}
          onBack={backFromEditor}
          onCheckUpdate={checkNow}
          onImport={() => navigate("import")}
          onNavigate={navigate}
          onOpenFolder={() => {
            openAppsFolder().catch((error) => notify(String(error), "error"));
          }}
          onUpdate={openUpdateDialog}
          updateVersion={updatePhase === "ready" ? undefined : update?.version}
          view={view}
        />

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full flex-col px-5 pb-16 pt-1">
            {!isTauri() ? (
              <div className="mb-4 flex items-start gap-2 rounded-xl bg-secondary px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                <p>浏览器预览模式：列表和创建结果都是模拟的。要在本机生成真正的应用，请用桌面端运行。</p>
              </div>
            ) : null}

            {editor ? (
              <AppEditor
                boot={boot}
                initial={editor}
                notify={notify}
                onDirtyChange={setEditorDirty}
                onSaved={handleSaved}
              />
            ) : view === "create" ? (
              <CreatePage
                boot={boot}
                busy={urlBusy}
                iconSize={prefs.iconSize}
                onCreateUrl={createFromUrl}
                onPickRecipe={openRecipe}
              />
            ) : view === "apps" ? (
              <AppsPage
                apps={apps}
                boot={boot}
                notify={notify}
                onAppsChange={setApps}
                onEdit={editApp}
                onGoCreate={() => setView("create")}
              />
            ) : (
              <ImportFlow
                notify={notify}
                onGoApps={() => setView("apps")}
                onImported={handleImported}
              />
            )}
          </div>
        </main>
      </div>

      <Dialog onOpenChange={handleUpdateOpenChange} open={updateOpen}>
        <DialogPopup className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {updatePhase === "ready"
                ? "更新已安装"
                : update
                  ? `发现新版本 ${update.version}`
                  : "检查更新"}
            </DialogTitle>
            <div className="text-sm text-muted-foreground">
              {updatePhase === "ready"
                ? "重启 Pane 后生效。"
                : update
                  ? `当前版本 v${update.currentVersion}，更新从 GitHub Releases 获取。`
                  : ""}
            </div>
          </DialogHeader>
          <DialogPanel>
            {update?.notes ? (
              <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {update.notes}
              </p>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                这个版本包含界面和稳定性改进。
              </p>
            )}

            {updatePhase === "downloading" ? (
              <div className="mt-5 space-y-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-border/60">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>正在下载更新</span>
                  <span className="font-mono tabular-nums">
                    {updateProgress.total
                      ? `${formatBytes(updateProgress.downloaded)} / ${formatBytes(updateProgress.total)}`
                      : formatBytes(updateProgress.downloaded)}
                  </span>
                </div>
              </div>
            ) : null}

            {updatePhase === "error" ? (
              <p className="mt-4 rounded-xl bg-secondary p-3 text-xs leading-5 text-muted-foreground">
                更新失败：{updateError}
              </p>
            ) : null}

            {updatePhase !== "ready" ? (
              <p className="mt-4 text-xs leading-5 text-muted-foreground">
                安装过程中应用会退出，完成后重新打开即可使用新版本。
              </p>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            {updatePhase === "ready" ? (
              <Button
                onClick={() => restartApp().catch((error) => notify(String(error), "error"))}
              >
                立即重启
              </Button>
            ) : (
              <>
                <DialogClose
                  disabled={updatePhase === "downloading"}
                  render={<Button variant="secondary" />}
                >
                  稍后
                </DialogClose>
                <Button loading={updatePhase === "downloading"} onClick={installNow}>
                  {updatePhase === "error" ? "重试" : "下载并安装"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogPopup>
      </Dialog>

      <Dialog onOpenChange={setAbout} open={about}>
        <DialogPopup className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pane</DialogTitle>
            <div className="text-sm text-muted-foreground">把任何网页变成轻量桌面应用。</div>
          </DialogHeader>
          <DialogPanel>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">应用版本</dt>
                <dd className="font-mono">v{boot.appVersion}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">运行时版本</dt>
                <dd className="font-mono">v{boot.runtimeVersion}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">平台</dt>
                <dd>{boot.platform}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">精选模板</dt>
                <dd>{boot.gallery.length} 个</dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button
                onClick={() => openExternal("https://github.com/tw93/Pake")}
                size="sm"
                variant="outline"
              >
                <ExternalLink />
                上游 Pake
              </Button>
              <Button
                onClick={() => openExternal("https://pake.run/zh")}
                size="sm"
                variant="outline"
              >
                <ExternalLink />
                桌面端官网
              </Button>
            </div>
            <p className="mt-6 flex gap-2 rounded-xl bg-secondary p-3 text-xs leading-5 text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Pane 是一个开源桌面端，使用 tw93/Pake 的运行时模板生成应用，按 GPL-3.0-or-later
                分发。“Pake”名称与商标归原作者所有。付费版的授权与支付功能不包含在本项目中。
              </span>
            </p>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button />}>知道了</DialogClose>
          </DialogFooter>
        </DialogPopup>
      </Dialog>

      <UiSettingsDialog
        onChange={applyPrefs}
        onOpenChange={setAppearance}
        open={appearance}
        prefs={prefs}
      />

      <Dialog
        onOpenChange={(open) => {
          if (!open) setExitGuard(null);
        }}
        open={exitGuard !== null}
      >
        <DialogPopup className="max-w-sm">
          <DialogHeader>
            <DialogTitle>放弃未保存的修改？</DialogTitle>
            <div className="text-sm text-muted-foreground">
              离开编辑器后，本次修改不会保存，应用也不会重新生成。
            </div>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>继续编辑</DialogClose>
            <Button
              onClick={() => {
                const run = exitGuard?.run;
                setExitGuard(null);
                run?.();
              }}
            >
              放弃修改
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </ToastProvider>
  );
}

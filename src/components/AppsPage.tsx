import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import {
  Boxes,
  Copy,
  Download,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  duplicateApp,
  exportApps,
  fileUrl,
  isTauri,
  launchApp,
  openAppsFolder,
  revealApp,
  uninstallApp,
  updateRuntime,
} from "../api";
import type { AppRecord, Bootstrap } from "../types";
import { AppIcon, FormGroup, ProgressOverlay, type ToastKind } from "./Common";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";

type Notify = (message: string, kind?: ToastKind) => void;

export function AppsPage({
  boot,
  apps,
  onEdit,
  onAppsChange,
  notify,
  onGoCreate,
}: {
  boot: Bootstrap;
  apps: AppRecord[];
  onEdit: (record: AppRecord) => void;
  onAppsChange: (apps: AppRecord[]) => void;
  notify: Notify;
  onGoCreate: () => void;
}) {
  const [uninstallTarget, setUninstallTarget] = useState<AppRecord | null>(null);
  const [deleteData, setDeleteData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyNote, setBusyNote] = useState("正在更新运行时…");

  const outdated = apps.filter((app) => app.runtimeVersion !== boot.runtimeVersion);

  const handleLaunch = async (app: AppRecord) => {
    try {
      await launchApp(app.id);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const handleDuplicate = async (app: AppRecord) => {
    try {
      const result = await duplicateApp(app.id);
      onAppsChange([...apps, result.app]);
      notify(`已创建 ${result.app.name}`);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const handleReveal = async (app: AppRecord) => {
    try {
      await revealApp(app.id);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const handleExport = async (app: AppRecord) => {
    if (!isTauri()) {
      notify("浏览器预览模式不能导出文件", "info");
      return;
    }
    try {
      const path = await save({
        defaultPath: `${app.name}.pake`,
        filters: [{ name: "Pake 配置", extensions: ["pake"] }],
      });
      if (!path) return;
      await exportApps([app.id], path);
      notify(`已导出 ${app.name}.pake`);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const handleExportAll = async () => {
    if (!isTauri()) {
      notify("浏览器预览模式不能导出文件", "info");
      return;
    }
    try {
      const path = await save({
        defaultPath: "Pake-UI-Apps.pake",
        filters: [{ name: "Pake 配置", extensions: ["pake"] }],
      });
      if (!path) return;
      await exportApps([], path);
      notify("已导出全部应用");
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const handleUpdate = async (ids: string[]) => {
    if (!isTauri()) {
      const updated = await updateRuntime(ids);
      onAppsChange(updated);
      notify("运行时已更新");
      return;
    }
    setBusyNote(ids.length === 0 ? "正在更新全部应用的运行时…" : "正在更新运行时…");
    setBusy(true);
    try {
      const updated = await updateRuntime(ids);
      onAppsChange(updated);
      notify("运行时已更新到最新版本");
    } catch (error) {
      notify(String(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmUninstall = async () => {
    if (!uninstallTarget) return;
    try {
      await uninstallApp(uninstallTarget.id, deleteData);
      onAppsChange(apps.filter((app) => app.id !== uninstallTarget.id));
      notify(`已卸载 ${uninstallTarget.name}`);
      setUninstallTarget(null);
      setDeleteData(false);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  return (
    <>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="px-1 text-sm text-muted-foreground">已创建 {apps.length} 个应用</p>
        <div className="-me-2 flex items-center gap-0.5">
          <Button
            onClick={() => openAppsFolder().catch((error) => notify(String(error), "error"))}
            size="sm"
            variant="ghost"
          >
            <FolderOpen />
            打开目录
          </Button>
          <Button disabled={apps.length === 0} onClick={handleExportAll} size="sm" variant="ghost">
            <Download />
            导出全部
          </Button>
          <Button
            disabled={outdated.length === 0}
            onClick={() => handleUpdate([])}
            size="sm"
            variant={outdated.length > 0 ? "secondary" : "ghost"}
          >
            <RefreshCw />
            全部更新
            {outdated.length > 0 ? (
              <span className="tabular-nums text-muted-foreground">{outdated.length}</span>
            ) : null}
          </Button>
        </div>
      </div>

      {apps.length === 0 ? (
        <div className="mt-2 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <div className="flex size-10 items-center justify-center rounded-full bg-secondary">
            <Boxes className="size-5 text-muted-foreground" />
          </div>
          <div>
            <div className="text-sm font-medium text-foreground">还没有创建应用</div>
            <p className="mt-1 text-sm text-muted-foreground">
              从精选模板挑一个，或者粘贴网址创建第一个应用
            </p>
          </div>
          <Button onClick={onGoCreate}>
            <Plus />
            新建应用
          </Button>
        </div>
      ) : (
        <FormGroup className="mt-2">
          {apps.map((app) => {
            const hasUpdate = app.runtimeVersion !== boot.runtimeVersion;
            return (
              <div className="flex flex-wrap items-center gap-3 px-4 py-3" key={app.id}>
                <AppIcon name={app.name} radius={12} size={44} src={fileUrl(app.iconPath)} />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-foreground">{app.name}</span>
                    {hasUpdate ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-700">
                        <span className="size-1.5 rounded-full bg-amber-500" />
                        运行时可更新
                      </span>
                    ) : null}
                    {app.recipeId ? (
                      <span className="text-xs text-muted-foreground">模板</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">{app.url}</div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button onClick={() => handleLaunch(app)} size="sm">
                    <Play />
                    打开
                  </Button>
                  <Button onClick={() => onEdit(app)} size="sm" variant="secondary">
                    <Pencil />
                    编辑
                  </Button>

                  <Menu>
                    <MenuTrigger
                      render={<Button aria-label="更多操作" size="icon-sm" variant="ghost" />}
                    >
                      <MoreHorizontal />
                    </MenuTrigger>
                    <MenuPopup align="end" className="w-44" sideOffset={6}>
                      <MenuItem onClick={() => handleDuplicate(app)}>
                        <Copy />
                        复制一份
                      </MenuItem>
                      <MenuItem onClick={() => handleReveal(app)}>
                        <FolderOpen />
                        在文件夹中显示
                      </MenuItem>
                      <MenuItem onClick={() => handleExport(app)}>
                        <Download />
                        导出 .pake
                      </MenuItem>
                      <MenuItem disabled={!hasUpdate} onClick={() => handleUpdate([app.id])}>
                        <RefreshCw />
                        更新运行时
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem
                        onClick={() => {
                          setDeleteData(false);
                          setUninstallTarget(app);
                        }}
                        variant="destructive"
                      >
                        <Trash2 />
                        卸载应用
                      </MenuItem>
                    </MenuPopup>
                  </Menu>
                </div>
              </div>
            );
          })}
        </FormGroup>
      )}

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setUninstallTarget(null);
            setDeleteData(false);
          }
        }}
        open={Boolean(uninstallTarget)}
      >
        <DialogPopup className="max-w-md">
          <DialogHeader>
            <DialogTitle>卸载 {uninstallTarget?.name}？</DialogTitle>
            <DialogDescription>会移除应用文件、开始菜单快捷方式和卸载信息。</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl bg-secondary p-4 transition-colors hover:bg-secondary/80"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("[data-slot=checkbox]")) return;
                setDeleteData(!deleteData);
              }}
            >
              <Checkbox
                checked={deleteData}
                className="mt-0.5"
                onCheckedChange={(checked) => setDeleteData(checked)}
              />
              <span className="flex flex-col gap-1">
                <span className="text-sm font-medium text-foreground">
                  同时删除登录状态和浏览数据
                </span>
                <span className="text-xs leading-5 text-muted-foreground">
                  不勾选时，重新创建同名应用可以继续使用原来的登录状态。
                </span>
              </span>
            </label>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>取消</DialogClose>
            <Button onClick={confirmUninstall} variant="destructive">
              卸载
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>

      {busy ? <ProgressOverlay note={busyNote} title="更新运行时" /> : null}
    </>
  );
}

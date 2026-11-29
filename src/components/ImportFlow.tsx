import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { FileDown, FolderOpen } from "lucide-react";
import { createApp, isTauri, parsePakeFile } from "../api";
import type { AppDraft, AppRecord } from "../types";
import { AppIcon, FormGroup, ProgressOverlay, SectionLabel, type ToastKind } from "./Common";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

type Notify = (message: string, kind?: ToastKind) => void;

export function ImportFlow({
  onImported,
  notify,
  onGoApps,
}: {
  onImported: (apps: AppRecord[]) => void;
  notify: Notify;
  onGoApps: () => void;
}) {
  const [drafts, setDrafts] = useState<AppDraft[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("正在创建应用…");

  const pickFile = async () => {
    if (!isTauri()) {
      notify("浏览器预览模式不能读取本地文件，请在 Pake UI 桌面端里导入", "info");
      return;
    }
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: "Pake 配置", extensions: ["pake"] }],
      });
      if (typeof path !== "string") return;
      const parsed = await parsePakeFile(path);
      setDrafts(parsed);
      setSelected(new Set(parsed.map((_, index) => index)));
      setFileName(path.split(/[\\/]/).pop() ?? path);
    } catch (error) {
      notify(String(error), "error");
    }
  };

  const toggle = (index: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const runImport = async () => {
    if (!drafts) return;
    const picked = drafts.filter((_, index) => selected.has(index));
    if (picked.length === 0) {
      notify("先勾选要导入的应用", "info");
      return;
    }
    setBusy(true);
    const created: AppRecord[] = [];
    try {
      for (const draft of picked) {
        setNote(`正在创建 ${draft.name}…`);
        const result = await createApp(draft, false, true);
        created.push(result.app);
      }
      onImported(created);
      notify(`已导入 ${created.length} 个应用`);
      setDrafts(null);
      setFileName("");
    } catch (error) {
      if (created.length > 0) onImported(created);
      notify(`导入中断：${String(error)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="mb-5 mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-semibold tracking-tight">导入配置</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            从 .pake 文件恢复应用，名称冲突时会自动加编号，不会覆盖已有应用
          </p>
        </div>
        {drafts && drafts.length > 0 ? (
          <Button onClick={onGoApps} size="sm" variant="secondary">
            前往我的应用
          </Button>
        ) : null}
      </header>

      <FormGroup>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-muted-foreground shadow-xs/5">
            <FileDown className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {fileName || "选择 .pake 配置文件"}
            </div>
            <div className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {fileName
                ? "包含应用名称、网址、图标、窗口和广告过滤设置"
                : "配置文件由 Pake UI 导出，导入后会重新生成本地应用"}
            </div>
          </div>
          <Button onClick={pickFile} size="sm" variant="secondary">
            <FolderOpen />
            选择文件
          </Button>
        </div>
      </FormGroup>

      {drafts ? (
        <>
          <SectionLabel
            action={
              <span className="text-xs tabular-nums text-muted-foreground">
                已选择 {selected.size} / {drafts.length}
              </span>
            }
          >
            待导入
          </SectionLabel>
          <FormGroup>
            {drafts.map((draft, index) => (
              <label
                className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
                key={`${draft.name}-${index}`}
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest("[data-slot=checkbox]")) return;
                  toggle(index);
                }}
              >
                <Checkbox checked={selected.has(index)} onCheckedChange={() => toggle(index)} />
                <AppIcon name={draft.name} radius={9} size={34} src={draft.icon ?? ""} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium text-foreground">{draft.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{draft.url}</span>
                </div>
              </label>
            ))}
          </FormGroup>
          <div className="mt-4 flex justify-end">
            <Button disabled={busy || selected.size === 0} onClick={runImport}>
              导入所选
            </Button>
          </div>
        </>
      ) : null}

      {busy ? <ProgressOverlay note={note} title="导入应用" /> : null}
    </>
  );
}

import { type ReactNode } from "react";
import { ArrowLeft, FileDown, FolderOpen, Info, MoreHorizontal, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

export type View = "create" | "apps" | "import";

function StatusPill({
  tone,
  dot,
  children,
}: {
  tone: "green" | "amber";
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium",
        tone === "green"
          ? "bg-emerald-600/10 text-emerald-700"
          : "bg-amber-500/15 text-amber-800",
      )}
    >
      {dot ? (
        <span
          className={cn(
            "size-1.5 rounded-full",
            tone === "green" ? "bg-emerald-600" : "bg-amber-500",
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

export function TopBar({
  view,
  editing,
  desktop,
  runtimeVersion,
  updateVersion,
  onNavigate,
  onBack,
  onImport,
  onOpenFolder,
  onAbout,
  onUpdate,
  onCheckUpdate,
}: {
  view: View;
  editing: boolean;
  desktop: boolean;
  runtimeVersion: string;
  updateVersion?: string;
  onNavigate: (view: View) => void;
  onBack: () => void;
  onImport: () => void;
  onOpenFolder: () => void;
  onAbout: () => void;
  onUpdate: () => void;
  onCheckUpdate: () => void;
}) {
  return (
    <header className="shrink-0 pt-6">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-2 px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[30px] font-bold leading-none tracking-tight text-foreground">
                Pake
              </h1>
              <StatusPill dot tone={desktop ? "green" : "amber"}>
                {desktop ? "本地运行" : "预览模式"}
              </StatusPill>
              <StatusPill tone="green">运行时 {runtimeVersion}</StatusPill>
              {updateVersion ? (
                <button
                  aria-label={`更新到 ${updateVersion}`}
                  className="inline-flex h-7 items-center rounded-full bg-emerald-600/10 px-3 text-[13px] font-medium text-emerald-700 transition-colors hover:bg-emerald-600/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
                  onClick={onUpdate}
                  type="button"
                >
                  更新 {updateVersion}
                </button>
              ) : null}
            </div>
            <p className="text-sm leading-5 text-muted-foreground">
              把任意网页变成 Windows 应用
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {editing ? (
              <Button
                className="rounded-full px-4"
                onClick={onBack}
                size="sm"
                variant="secondary"
              >
                <ArrowLeft />
                返回
              </Button>
            ) : null}

            <SegmentedControl size="lg">
              <SegmentedControlItem
                aria-current={view === "create" ? "page" : undefined}
                onClick={() => onNavigate("create")}
              >
                创建
              </SegmentedControlItem>
              <SegmentedControlItem
                aria-current={view === "apps" ? "page" : undefined}
                onClick={() => onNavigate("apps")}
              >
                我的应用
              </SegmentedControlItem>
            </SegmentedControl>

            <Menu>
              <MenuTrigger
                render={
                  <Button
                    aria-label="更多操作"
                    className="rounded-full"
                    size="icon-sm"
                    variant="secondary"
                  />
                }
              >
                <MoreHorizontal />
              </MenuTrigger>
              <MenuPopup align="end" className="w-48" sideOffset={6}>
                <MenuItem onClick={onImport}>
                  <FileDown />
                  导入配置
                </MenuItem>
                <MenuItem onClick={onOpenFolder}>
                  <FolderOpen />
                  打开应用目录
                </MenuItem>
                <MenuItem onClick={onCheckUpdate}>
                  <RefreshCw />
                  检查更新
                </MenuItem>
                <MenuSeparator />
                <MenuItem onClick={onAbout}>
                  <Info />
                  关于与开源许可
                </MenuItem>
              </MenuPopup>
            </Menu>
          </div>
        </div>
      </div>
    </header>
  );
}

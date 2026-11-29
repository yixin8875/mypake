import { type ReactNode } from "react";
import {
  ArrowLeft,
  FileDown,
  FolderOpen,
  Info,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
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
        "inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium",
        tone === "green"
          ? "bg-emerald-600/10 text-emerald-700"
          : "bg-amber-500/15 text-amber-800",
      )}
    >
      {dot ? (
        <span
          className={cn(
            "size-1 rounded-full",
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
  updateVersion,
  onNavigate,
  onBack,
  onImport,
  onOpenFolder,
  onAppearance,
  onAbout,
  onUpdate,
  onCheckUpdate,
}: {
  view: View;
  editing: boolean;
  desktop: boolean;
  updateVersion?: string;
  onNavigate: (view: View) => void;
  onBack: () => void;
  onImport: () => void;
  onOpenFolder: () => void;
  onAppearance: () => void;
  onAbout: () => void;
  onUpdate: () => void;
  onCheckUpdate: () => void;
}) {
  return (
    <header className="shrink-0 pt-4">
      <div className="mx-auto flex w-full flex-col gap-1 px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="font-heading text-[24px] font-semibold leading-none tracking-tight text-foreground">
                Pane
              </h1>
              <StatusPill dot tone={desktop ? "green" : "amber"}>
                {desktop ? "本地运行" : "预览模式"}
              </StatusPill>
              {updateVersion ? (
                <button
                  aria-label={`更新到 ${updateVersion}`}
                  className="inline-flex h-5 items-center rounded-full bg-emerald-600/10 px-2 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-600/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
                  onClick={onUpdate}
                  type="button"
                >
                  更新 {updateVersion}
                </button>
              ) : null}
            </div>
            <p className="text-[12px] leading-4 text-muted-foreground">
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

            <SegmentedControl size="sm">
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
                <MenuItem onClick={onAppearance}>
                  <SlidersHorizontal />
                  外观设置
                </MenuItem>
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

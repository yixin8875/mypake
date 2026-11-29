import { useEffect, useState, type ReactNode } from "react";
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
import { Slider } from "@/components/ui/slider";
import { DEFAULT_UI_PREFS, UI_PREFS_LIMITS, type UiPrefs } from "../types";

function PrefsRow({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-sm text-foreground">{label}</span>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">{value}</span>
      </div>
      {children}
    </div>
  );
}

export function UiSettingsDialog({
  open,
  prefs,
  onOpenChange,
  onChange,
}: {
  open: boolean;
  prefs: UiPrefs;
  onOpenChange: (open: boolean) => void;
  onChange: (prefs: UiPrefs) => void;
}) {
  const [draft, setDraft] = useState(prefs);

  useEffect(() => {
    if (open) setDraft(prefs);
  }, [open, prefs]);

  const commit = (next: UiPrefs) => {
    setDraft(next);
    onChange(next);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="max-w-sm">
        <DialogHeader>
          <DialogTitle>外观</DialogTitle>
          <div className="text-sm text-muted-foreground">调整窗口与图标大小，保存后下次启动沿用。</div>
        </DialogHeader>
        <DialogPanel className="space-y-6">
          <PrefsRow label="窗口宽度" value={`${draft.windowWidth} px`}>
            <Slider
              getAriaLabel={() => "窗口宽度"}
              max={UI_PREFS_LIMITS.windowWidth.max}
              min={UI_PREFS_LIMITS.windowWidth.min}
              onValueChange={(value) => setDraft({ ...draft, windowWidth: Number(value) })}
              onValueCommitted={(value) =>
                commit({ ...draft, windowWidth: Number(value) })
              }
              step={UI_PREFS_LIMITS.windowWidth.step}
              value={draft.windowWidth}
            />
          </PrefsRow>

          <PrefsRow label="窗口高度" value={`${draft.windowHeight} px`}>
            <Slider
              getAriaLabel={() => "窗口高度"}
              max={UI_PREFS_LIMITS.windowHeight.max}
              min={UI_PREFS_LIMITS.windowHeight.min}
              onValueChange={(value) => setDraft({ ...draft, windowHeight: Number(value) })}
              onValueCommitted={(value) =>
                commit({ ...draft, windowHeight: Number(value) })
              }
              step={UI_PREFS_LIMITS.windowHeight.step}
              value={draft.windowHeight}
            />
          </PrefsRow>

          <PrefsRow label="图标大小" value={`${draft.iconSize} px`}>
            <Slider
              getAriaLabel={() => "图标大小"}
              max={UI_PREFS_LIMITS.iconSize.max}
              min={UI_PREFS_LIMITS.iconSize.min}
              onValueChange={(value) => setDraft({ ...draft, iconSize: Number(value) })}
              onValueCommitted={(value) => commit({ ...draft, iconSize: Number(value) })}
              step={UI_PREFS_LIMITS.iconSize.step}
              value={draft.iconSize}
            />
          </PrefsRow>

          <p className="rounded-xl bg-secondary/70 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
            列数会随窗口宽度和图标大小自动调整：窗口越窄、图标越大，每行就越少。
          </p>
        </DialogPanel>
        <DialogFooter>
          <Button onClick={() => commit(DEFAULT_UI_PREFS)} variant="secondary">
            恢复默认
          </Button>
          <DialogClose render={<Button />}>完成</DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

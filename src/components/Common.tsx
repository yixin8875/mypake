import { type CSSProperties, type ReactNode, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogPopup } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const ICON_COLORS = ["#2f6f5e", "#b05938", "#465b8c", "#764f80", "#5c6f3d", "#9b742b"];

function colorFor(name: string): string {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.codePointAt(0)!) % 997;
  }
  return ICON_COLORS[hash % ICON_COLORS.length];
}

export function AppIcon({
  src,
  name,
  size = 40,
  radius = 10,
  fit = "cover",
  inset = 16,
}: {
  src?: string | null;
  name: string;
  size?: number;
  radius?: number;
  fit?: "cover" | "contain";
  inset?: number;
}) {
  const letter = name.trim().charAt(0).toUpperCase() || "P";
  const contain = fit === "contain";

  return (
    <Avatar
      className={cn(
        "border border-black/[0.06] text-white shadow-xs/5",
        contain && "bg-card",
      )}
      style={
        {
          "--avatar-size": `${size}px`,
          borderRadius: `${radius}px`,
        } as CSSProperties
      }
    >
      {src ? (
        <AvatarImage
          alt=""
          className={contain ? "object-contain" : undefined}
          draggable={false}
          src={src}
          style={contain ? { padding: `${inset}px` } : undefined}
        />
      ) : null}
      <AvatarFallback className="text-white" style={{ background: colorFor(name) }}>
        {letter}
      </AvatarFallback>
    </Avatar>
  );
}

/** 原版里的浅灰设置组：圆角容器，行之间用发丝线分隔。 */
export function FormGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl bg-secondary text-sm shadow-xs/5",
        className,
      )}
    >
      <div className="flex flex-col divide-y divide-border/60">{children}</div>
    </div>
  );
}

export function SectionLabel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-2 mt-7 flex items-center justify-between gap-3 px-1 first:mt-0">
      <span className="text-sm font-medium text-muted-foreground">{children}</span>
      {action}
    </div>
  );
}

export function CollapsibleSection({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="mt-7">
      <button
        aria-expanded={open}
        className="mb-2 flex w-full items-center justify-between gap-3 px-1 text-left"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <span className="flex min-w-0 items-baseline gap-3">
          <span className="shrink-0 text-sm font-medium text-muted-foreground">{title}</span>
          <span className="truncate text-xs text-muted-foreground/80">{summary}</span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? children : null}
    </section>
  );
}

export function SwitchRow({
  title,
  desc,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex min-h-14 items-center justify-between gap-6 px-4 py-3 ${
        disabled ? "" : "cursor-pointer transition-colors hover:bg-accent/30"
      }`}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      <span className="min-w-0 text-[15px] leading-5 text-foreground">
        {title}
        {desc ? <span className="text-muted-foreground">，{desc}</span> : null}
      </span>
      <Switch
        aria-label={title}
        checked={checked}
        className="[--thumb-size:--spacing(5)] sm:[--thumb-size:--spacing(5)]"
        disabled={disabled}
        onCheckedChange={onChange}
        onClick={(event) => event.stopPropagation()}
      />
    </div>
  );
}

export type ToastKind = "ok" | "error" | "info";

export function ProgressOverlay({ title, note }: { title: string; note: string }) {
  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogPopup className="max-w-sm" showCloseButton={false}>
        <div className="flex flex-col items-center gap-4 px-8 py-10 text-center">
          <Spinner className="size-5 text-muted-foreground" />
          <div className="space-y-1.5">
            <div className="font-medium text-foreground">{title}</div>
            <div className="text-sm text-muted-foreground">{note}</div>
          </div>
        </div>
      </DialogPopup>
    </Dialog>
  );
}

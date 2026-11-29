import { useMemo, useState } from "react";
import { ArrowRight, Link2, SearchX } from "lucide-react";
import type { Bootstrap, GalleryApp } from "../types";
import { CATEGORY_LABELS } from "../types";
import { GALLERY_ICON_FIT, GALLERY_ICONS } from "../lib/gallery-icons";
import { AppIcon } from "./Common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function localized(value: { en: string; "zh-Hans": string }): string {
  return value["zh-Hans"] || value.en;
}

function looksLikeUrl(value: string): boolean {
  const text = value.trim();
  if (!text || /\s/.test(text)) return false;
  if (/^https?:\/\//i.test(text)) return true;
  return /^[\w-]+(\.[\w-]+)+([/?#][^\s]*)?$/.test(text);
}

export function CreatePage({
  boot,
  onCreateUrl,
  onPickRecipe,
  busy,
  iconSize,
}: {
  boot: Bootstrap;
  onCreateUrl: (url: string) => void;
  onPickRecipe: (recipe: GalleryApp) => void;
  busy: boolean;
  iconSize: number;
}) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("all");

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const recipe of boot.gallery) seen.add(recipe.category);
    return ["all", ...Array.from(seen)];
  }, [boot.gallery]);

  const needle = text.trim().toLowerCase();
  const isUrl = looksLikeUrl(text);

  const filtered = useMemo(() => {
    return boot.gallery.filter((recipe) => {
      if (category !== "all" && recipe.category !== category) return false;
      if (!needle) return true;
      return (
        localized(recipe.name).toLowerCase().includes(needle) ||
        localized(recipe.description).toLowerCase().includes(needle) ||
        recipe.url.toLowerCase().includes(needle)
      );
    });
  }, [boot.gallery, category, needle]);

  return (
    <>
      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = text.trim();
          if (trimmed && isUrl) onCreateUrl(trimmed);
        }}
      >
        <div className="relative">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            aria-label="粘贴网址或搜索应用"
            className="h-11 rounded-xl bg-card pl-9 pr-10 text-[13px] sm:h-11 sm:text-[13px] [&>input]:h-full [&>input]:leading-[2.75rem]"
            onChange={(event) => setText(event.target.value)}
            placeholder="粘贴网址或搜索下面应用开始创建"
            spellCheck={false}
            value={text}
          />
          {isUrl ? (
            <Button
              aria-label="创建应用"
              className="absolute right-1.5 top-1/2 size-7 -translate-y-1/2 rounded-md"
              disabled={busy}
              loading={busy}
              size="icon-sm"
              type="submit"
            >
              <ArrowRight />
            </Button>
          ) : null}
        </div>
      </form>

      <div className="mb-4 mt-2.5 flex flex-wrap gap-1.5">
        {categories.map((item) => {
          const active = category === item;
          return (
            <button
              aria-pressed={active}
              className={`h-6 rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
              key={item}
              onClick={() => setCategory(item)}
              type="button"
            >
              {item === "all" ? "全部" : CATEGORY_LABELS[item] ?? item}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <SearchX className="size-5 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {isUrl ? "按 Enter 或右侧按钮创建这个网址的应用" : `没有找到「${text.trim()}」`}
          </p>
        </div>
      ) : (
        <div
          className="grid gap-x-2 gap-y-4"
          style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${iconSize + 24}px, 1fr))` }}
        >
          {filtered.map((recipe) => {
            const name = localized(recipe.name);
            return (
              <button
                className="group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-center transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                key={recipe.id}
                onClick={() => onPickRecipe(recipe)}
                type="button"
              >
                <AppIcon
                  fit={GALLERY_ICON_FIT[recipe.id] ?? "cover"}
                  inset={Math.round(iconSize / 6)}
                  name={name}
                  radius={Math.round(iconSize * 0.24)}
                  size={iconSize}
                  src={GALLERY_ICONS[recipe.id] ?? recipe.icon}
                />
                <span className="w-full truncate text-[12px] leading-4 text-foreground">
                  {name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

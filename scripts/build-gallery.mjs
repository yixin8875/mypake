import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const appsDir = join(root, "runtime-src", "gallery", "apps");
const outFile = join(root, "src-tauri", "resources", "gallery.json");

const WINDOW_FIELDS = {
  width: "width",
  height: "height",
  min_width: "minWidth",
  min_height: "minHeight",
  hide_title_bar: "hideTitleBar",
  dark_mode: "darkMode",
  incognito: "incognito",
  maximize: "maximize",
  always_on_top: "alwaysOnTop",
  new_window: "newWindow",
  enable_find: "enableFind",
  force_internal_navigation: "forceInternalNavigation",
  internal_url_regex: "internalUrlRegex",
  zoom: "zoom",
  user_agent: "userAgent",
};

const recipes = [];
for (const file of (await readdir(appsDir)).filter((name) => name.endsWith(".json")).sort()) {
  const raw = JSON.parse(await readFile(join(appsDir, file), "utf8"));
  const window = {};
  for (const [snake, camel] of Object.entries(WINDOW_FIELDS)) {
    if (raw.window && raw.window[snake] !== undefined) window[camel] = raw.window[snake];
  }
  const readInject = async (name) => {
    if (!name) return "";
    try {
      return await readFile(join(appsDir, name), "utf8");
    } catch {
      return "";
    }
  };
  recipes.push({
    id: raw.id,
    version: raw.version,
    name: raw.name,
    url: raw.url,
    category: raw.category,
    description: raw.description,
    icon: raw.icon,
    window,
    injectCss: await readInject(raw.inject_css),
    injectJs: await readInject(raw.inject_js),
    platforms: raw.platforms ?? [],
  });
}

await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify(recipes, null, 2) + "\n");
console.log(`gallery.json: ${recipes.length} recipes -> ${outFile}`);

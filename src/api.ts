import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { mockBootstrap } from "./mock";
import type { AppDraft, AppRecord, Bootstrap, InstallResult, SiteInfo, UiPrefs } from "./types";

export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const mockState = { boot: mockBootstrap() };

export async function bootstrap(): Promise<Bootstrap> {
  if (!isTauri()) return mockState.boot;
  return invoke<Bootstrap>("bootstrap");
}

export async function savePrefs(prefs: UiPrefs): Promise<UiPrefs> {
  if (!isTauri()) return prefs;
  return invoke<UiPrefs>("save_prefs", { prefs });
}

export async function fetchSiteInfo(url: string): Promise<SiteInfo> {
  if (!isTauri()) {
    const host = url.replace(/^https?:\/\//, "").split("/")[0] || url;
    return { title: host.replace(/^www\./, ""), iconUrl: `https://${host}/favicon.ico` };
  }
  return invoke<SiteInfo>("fetch_site_info", { url });
}

export async function createApp(
  draft: AppDraft,
  replace: boolean,
  renameOnConflict: boolean,
): Promise<InstallResult> {
  if (!isTauri()) {
    const record: AppRecord = {
      ...draft,
      id: `mock-${Date.now()}`,
      identifier: `com.pakeui.${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mock`,
      installDir: `C:\\Users\\you\\AppData\\Local\\Programs\\Pake Apps\\${draft.name}`,
      exePath: `C:\\Users\\you\\AppData\\Local\\Programs\\Pake Apps\\${draft.name}\\${draft.name}.exe`,
      iconPath: draft.icon ?? "",
      runtimeVersion: mockState.boot.runtimeVersion,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockState.boot.apps = [...mockState.boot.apps, record];
    return { app: record, warnings: [] };
  }
  return invoke<InstallResult>("create_app", { draft, replace, renameOnConflict });
}

export async function updateApp(id: string, draft: AppDraft): Promise<InstallResult> {
  if (!isTauri()) {
    const existing = mockState.boot.apps.find((app) => app.id === id);
    if (!existing) throw new Error("找不到这个应用");
    const updated: AppRecord = { ...existing, ...draft, updatedAt: new Date().toISOString() };
    mockState.boot.apps = mockState.boot.apps.map((app) => (app.id === id ? updated : app));
    return { app: updated, warnings: [] };
  }
  return invoke<InstallResult>("update_app", { id, draft });
}

export async function duplicateApp(id: string): Promise<InstallResult> {
  if (!isTauri()) {
    const existing = mockState.boot.apps.find((app) => app.id === id);
    if (!existing) throw new Error("找不到这个应用");
    return createApp(
      {
        name: `${existing.name} 2`,
        url: existing.url,
        icon: existing.icon,
        settings: existing.settings,
        recipeId: existing.recipeId,
        recipeVersion: existing.recipeVersion,
        customizedFields: existing.customizedFields,
      },
      false,
      true,
    );
  }
  return invoke<InstallResult>("duplicate_app", { id });
}

export async function launchApp(id: string): Promise<void> {
  if (!isTauri()) return;
  return invoke("launch_app", { id });
}

export async function uninstallApp(id: string, deleteData: boolean): Promise<void> {
  if (!isTauri()) {
    mockState.boot.apps = mockState.boot.apps.filter((app) => app.id !== id);
    return;
  }
  return invoke("uninstall_app", { id, deleteData });
}

export async function revealApp(id: string): Promise<void> {
  if (!isTauri()) return;
  return invoke("reveal_app", { id });
}

export async function openAppsFolder(): Promise<void> {
  if (!isTauri()) return;
  return invoke("open_apps_folder");
}

export async function exportApps(ids: string[], path: string): Promise<void> {
  if (!isTauri()) return;
  return invoke("export_apps", { ids, path });
}

export async function parsePakeFile(path: string): Promise<AppDraft[]> {
  if (!isTauri()) return [];
  return invoke<AppDraft[]>("parse_pake_file", { path });
}

export async function updateRuntime(ids: string[]): Promise<AppRecord[]> {
  if (!isTauri()) {
    mockState.boot.apps = mockState.boot.apps.map((app) => ({
      ...app,
      runtimeVersion: mockState.boot.runtimeVersion,
    }));
    return mockState.boot.apps;
  }
  return invoke<AppRecord[]>("update_runtime", { ids });
}

export function fileUrl(path: string): string {
  if (!path) return "";
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  if (!isTauri()) return "";
  try {
    return convertFileSrc(path);
  } catch {
    return "";
  }
}

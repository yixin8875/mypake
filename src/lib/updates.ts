import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isTauri } from "../api";

export type UpdateInfo = {
  version: string;
  currentVersion: string;
  date?: string;
  notes?: string;
  update: Update | null;
};

export type UpdateProgress = { downloaded: number; total?: number };

/** Browser-only demo data, enabled with `?update` in the Vite dev server. */
function mockUpdate(): UpdateInfo | null {
  if (!import.meta.env.DEV) return null;
  if (!new URLSearchParams(window.location.search).has("update")) return null;
  return {
    version: "0.1.1",
    currentVersion: "0.1.0",
    notes: "· 优化精选模板图标的加载速度\n· 修复导入配置时偶发的重名提示\n· 窗口尺寸输入支持直接回车确认",
    update: null,
  };
}

/** Checks the GitHub release feed configured in tauri.conf.json. */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauri()) return mockUpdate();
  const update = await check({ timeout: 20000 });
  if (!update) return null;
  return {
    version: update.version,
    currentVersion: update.currentVersion,
    date: update.date,
    notes: update.body,
    update,
  };
}

/** Downloads and installs the pending update. On Windows the app exits while installing. */
export async function installUpdate(
  info: UpdateInfo,
  onProgress: (progress: UpdateProgress) => void,
): Promise<void> {
  if (!info.update) {
    for (let step = 1; step <= 8; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, 140));
      onProgress({ downloaded: step, total: 8 });
    }
    return;
  }

  let downloaded = 0;
  let total: number | undefined;
  await info.update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      total = event.data.contentLength;
      onProgress({ downloaded: 0, total });
    } else if (event.event === "Progress") {
      downloaded += event.data.chunkLength;
      onProgress({ downloaded, total });
    } else {
      onProgress({ downloaded: total ?? downloaded, total });
    }
  });
}

export async function restartApp(): Promise<void> {
  if (!isTauri()) return;
  await relaunch();
}

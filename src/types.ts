export type NavigationBarStyle = "tab" | "hot" | "ghost" | "reveal" | "classic";

export type NavigationBarPosition =
  | "bottom_left"
  | "bottom_right"
  | "top_left"
  | "top_right"
  | "bottom_center";

export interface Settings {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  zoom: number;
  fullscreen: boolean;
  maximize: boolean;
  hideTitleBar: boolean;
  transparentTitleBar: boolean;
  hideWindowDecorations: boolean;
  darkMode: boolean;
  hideOnClose: boolean;
  startToTray: boolean;
  showSystemTray: boolean;
  navigationButtons: boolean;
  navigationBarStyle: NavigationBarStyle;
  navigationBarPosition: NavigationBarPosition;
  hideDockIcon: boolean;
  launchAtLogin: boolean;
  restoreLastUrl: boolean;
  multiWindow: boolean;
  multiInstance: boolean;
  newWindow: boolean;
  alwaysOnTop: boolean;
  incognito: boolean;
  enableFind: boolean;
  passwordAutosave: boolean;
  enableWasm: boolean;
  ignoreCertificateErrors: boolean;
  basicAuth: boolean;
  disabledWebShortcuts: boolean;
  forceInternalNavigation: boolean;
  userAgent: string;
  internalUrlRegex: string;
  activationShortcut: string;
  proxyUrl: string;
  downloadDir: string;
  contentBlocking: string[];
  customCss: string;
  customJs: string;
}

export interface AppDraft {
  name: string;
  url: string;
  icon?: string | null;
  settings: Settings;
  recipeId?: string | null;
  recipeVersion?: number | null;
  customizedFields: string[];
}

export interface AppRecord extends AppDraft {
  id: string;
  identifier: string;
  installDir: string;
  exePath: string;
  iconPath: string;
  runtimeVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface Localized {
  en: string;
  "zh-Hans": string;
}

export interface GalleryApp {
  id: string;
  version: number;
  name: Localized;
  url: string;
  category: string;
  description: Localized;
  icon: string;
  window: Partial<Settings>;
  injectCss: string;
  injectJs: string;
  platforms: string[];
}

export interface UiPrefs {
  windowWidth: number;
  windowHeight: number;
  iconSize: number;
}

export const DEFAULT_UI_PREFS: UiPrefs = {
  windowWidth: 520,
  windowHeight: 760,
  iconSize: 64,
};

export const UI_PREFS_LIMITS = {
  windowWidth: { min: 480, max: 1000, step: 20 },
  windowHeight: { min: 520, max: 1200, step: 20 },
  iconSize: { min: 40, max: 96, step: 4 },
} as const;

export interface Bootstrap {
  platform: "windows" | "macos" | "linux" | string;
  appVersion: string;
  runtimeVersion: string;
  defaultSettings: Settings;
  prefs: UiPrefs;
  gallery: GalleryApp[];
  apps: AppRecord[];
}

export interface SiteInfo {
  title: string;
  iconUrl: string | null;
}

export interface InstallResult {
  app: AppRecord;
  warnings: string[];
}

export const CATEGORY_LABELS: Record<string, string> = {
  ai: "AI",
  productivity: "效率",
  developer: "开发",
  media: "影音",
  reading: "阅读",
  social: "社交",
  other: "其他",
};

export const SIZE_PRESETS = [
  { label: "手机", width: 390, height: 844, hint: "竖屏网页应用" },
  { label: "平板", width: 820, height: 1180, hint: "接近 iPad 比例" },
  { label: "电脑", width: 1200, height: 780, hint: "默认尺寸" },
  { label: "大屏", width: 1440, height: 920, hint: "宽屏工作台" },
];

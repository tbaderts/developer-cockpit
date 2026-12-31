import { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { ConfigService } from './services/ConfigService';
import { WatcherService } from './services/WatcherService';
import { windowBroadcast } from './windowBroadcast';
import { registerConfigIpc } from './ipc/config.ipc';
import { registerShellIpc } from './ipc/shell.ipc';
import { registerKbIpc, rescanKbIpc, resetKbIpc } from './ipc/kb.ipc';
import { registerFsIpc, resetFsIpc } from './ipc/fs.ipc';
import { registerRequirementsIpc, resetRequirementsIpc } from './ipc/requirements.ipc';
import { registerGitIpc, resetGitIpc } from './ipc/git.ipc';
import { registerSpecsIpc } from './ipc/specs.ipc';
import { registerSpecTicketsIpc, resetSpecTicketsIpc } from './ipc/specTickets.ipc';
import { registerApiExplorerIpc } from './ipc/apiExplorer.ipc';
import { registerStoryboardsIpc, type StoryboardsIpc } from './ipc/storyboards.ipc';
import { registerAiIpc, type AiIpc } from './ipc/ai.ipc';
import { registerDockerIpc } from './ipc/docker.ipc';
import { registerKubernetesIpc } from './ipc/kubernetes.ipc';
import { registerCiIpc, resetCiIpc } from './ipc/ci.ipc';
import { CiTokenStore } from './services/ci/CiTokenStore';
import { registerWorkspacesIpc } from './ipc/workspaces.ipc';
import { registerMonitorIpc } from './ipc/monitor.ipc';
import { PROJECT_CONFIG_FILE } from '../shared/projectConfig';
import { setKbBundlePrefix } from '../shared/kbPath';
import { KbService } from './services/KbService';
import { kbLiveRefresh } from './services/KbLiveRefresh';
import { AiUsageTracker } from './ai/AiUsageTracker';
import { KeyStore, electronKeyCrypto } from './ai/KeyStore';
import { migrateAiKeys } from './ai/keyMigration';
import { registerAiKeysIpc } from './ipc/aiKeys.ipc';
import { resolveStoryboardsConfig } from './services/ConfigService';
import { expandRoots } from './storyboards/roots';
import { parseAssetUrl, resolveAsset } from './storyboards/assets';
import { ASSET_SCHEME } from './storyboards/StoryboardService';
import { createApplicationMenu } from './menu';
import { guardWindow } from './security/navigation';
import { isOwnPageCall, trustedIpc } from './security/trustedIpc';
import { nextAssistantKb, runSwitchSteps, switchSteps } from './workspaceSwitch';
import { windowIconPath } from './windowIcon';
import type { CockpitConfig } from '../shared/types/config';

/** Extra API Explorer template files live outside the watched folders; watch them by path. */
const templateWatchPaths = (config: CockpitConfig) =>
  (config.infrastructure.apiTemplateSources ?? []).filter((p) => p.trim()).map((p) => path.resolve(config.general.workspaceRoot, p.trim()));

/** Storyboard roots may live outside the fixed watched folders (configurable globs). */
const storyboardWatchPaths = (config: CockpitConfig) => {
  const sb = resolveStoryboardsConfig(config.storyboards);
  return sb.enabled ? expandRoots(config.general.workspaceRoot, sb.roots).roots.map((r) => r.dir) : [];
};
const extraWatchPaths = (config: CockpitConfig) => [...templateWatchPaths(config), ...storyboardWatchPaths(config)];

/** Workspace-relative paths the watcher follows: cockpit.yaml, the knowledge bases, the project's `watch` list. */
const projectWatchPaths = (config: CockpitConfig, watch: string[]) => [
  PROJECT_CONFIG_FILE,
  config.knowledgeBase.rootPath,
  ...(config.knowledgeBase.additionalRoots ?? []),
  ...watch,
];

// Illustrations reach <img> through this scheme only, never as file:// URLs (SPEC-0014).
protocol.registerSchemesAsPrivileged([{ scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: false } }]);

let mainWindow: BrowserWindow | null = null;
let configService: ConfigService;
let watcherService: WatcherService;
let storyboards: StoryboardsIpc;
let aiIpc: AiIpc;
let aiKb: KbService | null = null;
let keyStore: KeyStore;
let ciTokens: CiTokenStore;

/** Where every service sends its events: the main window only. */
const events = windowBroadcast(() => mainWindow);
const isDev = process.env.DEV_SERVER === 'true';
/** The only page the main window shows, and the only one that may call the API (DC-0014). */
const PAGE_URL = isDev ? 'http://localhost:5180/' : pathToFileURL(path.join(__dirname, '../renderer/index.html')).href;

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Developer Cockpit',
    icon: windowIconPath(isDev, __dirname),
    // The menu bar stays out of the way: Alt shows it, and its shortcuts work while it is hidden.
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  guardWindow(mainWindow.webContents, PAGE_URL, (url) => shell.openExternal(url));

  await mainWindow.loadURL(PAGE_URL);
  // DevTools on request only (COCKPIT_DEVTOOLS=1); Ctrl+Shift+I or View → Toggle Developer Tools opens them any time.
  if (isDev && process.env.COCKPIT_DEVTOOLS === '1') mainWindow.webContents.openDevTools({ mode: 'bottom' });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function initServices(): Promise<void> {
  configService = new ConfigService();
  // AI provider keys live encrypted in their own file (SPEC-0063); safeStorage is usable here
  // because initServices runs after app.whenReady(). A plain-text key in config.json is moved
  // into the store on load, before any save.
  keyStore = new KeyStore(configService.getConfigDir(), electronKeyCrypto(safeStorage));
  // The CI provider token (DC-0003) uses the same encryption, in its own file.
  ciTokens = new CiTokenStore(configService.getConfigDir(), electronKeyCrypto(safeStorage));
  await configService.load({ migrateKeys: (config) => migrateAiKeys(config, keyStore) });

  const config = configService.getConfig();
  const project = configService.getProject().config;
  setKbBundlePrefix(config.knowledgeBase.rootPath, config.knowledgeBase.additionalRoots);
  watcherService = new WatcherService(config.general.workspaceRoot, events, projectWatchPaths(config, project.watch));
  watcherService.setExtraPaths(extraWatchPaths(config));
}

/** The assistant's local KB: the knowledge base and its additional roots (not scanned yet). */
function newAssistantKb(): KbService {
  return new KbService(configService.getKnowledgeBasePath(), configService.getAdditionalKnowledgeRoots());
}

/** Moves the assistant's KB to the configured roots when they changed, and scans it. */
function retargetAssistantKb(): void {
  const next = nextAssistantKb(aiKb, configService.getKnowledgeBasePath(), configService.getAdditionalKnowledgeRoots());
  if (!aiKb || !next) return; // not built yet (built on first use), or unchanged
  aiKb = next;
  void aiKb.scan().catch((err) => console.warn(`[ai] KB scan failed: ${(err as Error).message}`));
}

/**
 * Moves the running app to the workspace just saved (DC-0002): every service bound to the root, the
 * file watcher, the assistant's KB, storyboards, the KB citation prefix and the Help menu, then
 * reloads the page so every view starts on the new workspace. Best effort per step.
 */
async function switchWorkspace(): Promise<void> {
  const config = configService.getConfig();
  const project = configService.getProject().config;
  await runSwitchSteps(switchSteps({
    resetCaches: () => [resetFsIpc, resetGitIpc, resetCiIpc, resetKbIpc, resetRequirementsIpc, resetSpecTicketsIpc].forEach((reset) => reset()),
    retargetWatcher: () => {
      watcherService.retarget(config.general.workspaceRoot, projectWatchPaths(config, project.watch));
      watcherService.setExtraPaths(extraWatchPaths(config));
    },
    reconfigureStoryboards: () => storyboards.reconfigure(config),
    retargetAssistantKb,
    setKbPrefix: () => setKbBundlePrefix(config.knowledgeBase.rootPath, config.knowledgeBase.additionalRoots),
    rebuildMenu: () => createApplicationMenu(project.links),
    reload: () => {
      if (!mainWindow) throw new Error('no window to reload');
      mainWindow.webContents.reload();
    },
  }));
}

function registerAllIpc(): void {
  const ipc = trustedIpc(ipcMain, (event) => isOwnPageCall(event, mainWindow?.webContents, PAGE_URL));
  registerConfigIpc(ipc, configService, (config) => {
    watcherService.setExtraPaths(extraWatchPaths(config));
    storyboards.reconfigure(configService.getConfig());
    setKbBundlePrefix(configService.getConfig().knowledgeBase.rootPath, configService.getConfig().knowledgeBase.additionalRoots);
    // A KB root change rebuilds the assistant's KB on its next run (cheap, idempotent scan).
    retargetAssistantKb();
  });
  registerShellIpc(ipc);
  registerKbIpc(ipc, configService);
  registerFsIpc(ipc, configService);
  registerRequirementsIpc(ipc, configService);
  registerGitIpc(ipc, configService);
  registerSpecsIpc(ipc, configService);
  registerSpecTicketsIpc(ipc, configService);
  registerApiExplorerIpc(ipc, configService);
  // The AI assistant's KB follows the configured KB path (rebuilt on a settings change above);
  // scanning is idempotent, and a search before the scan lands simply returns nothing.
  const assistantKb = () => (aiKb ??= newAssistantKb());
  void assistantKb().scan().catch((err) => console.warn(`[ai] KB scan failed: ${(err as Error).message}`));
  aiIpc = registerAiIpc(ipc, {
    configService,
    kb: assistantKb,
    usage: new AiUsageTracker(configService.getConfigDir()),
    broadcast: events.broadcast,
    keys: keyStore,
  });
  registerAiKeysIpc(ipc, { keyStore, configService });
  registerDockerIpc(ipc, {
    configService,
    dockerPath: configService.getConfig().infrastructure.dockerPath,
  });
  registerWorkspacesIpc(ipc, {
    configService,
    // A switch rebinds the running app and reloads the page, no restart (DC-0002).
    switched: switchWorkspace,
  });
  registerKubernetesIpc(ipc, {
    configService,
    kubectlPath: configService.getConfig().infrastructure.kubectlPath,
  });
  registerCiIpc(ipc, { configService, tokens: ciTokens });
  registerMonitorIpc(ipc, configService);
  storyboards = registerStoryboardsIpc(ipc, {
    configService,
    keys: keyStore,
    broadcast: events.broadcast,
    chooseSaveFile: async (defaultName, extension) => {
      const filters = { mmd: { name: 'Mermaid', extensions: ['mmd'] }, html: { name: 'HTML', extensions: ['html'] }, pdf: { name: 'PDF', extensions: ['pdf'] } };
      const options = { defaultPath: defaultName, filters: [filters[extension]] };
      const result = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      return result.canceled || !result.filePath ? null : result.filePath;
    },
    writeFile: (file, content) => fs.writeFileSync(file, content),
    printToPdf: async (html) => {
      // A hidden window without script or node access renders the script-free handout.
      const win = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      try {
        await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        return await win.webContents.printToPDF({ printBackground: true });
      } finally {
        win.destroy();
      }
    },
  });
  watcherService.onPath((filePath, kind) => storyboards.onWatcherPath(filePath, kind));
  // The Knowledge Base view and the assistant each hold a scanned copy; both follow the disk.
  watcherService.onPath(kbLiveRefresh({
    roots: () => [configService.getKnowledgeBasePath(), ...configService.getAdditionalKnowledgeRoots().map((r) => r.path)],
    rescan: async () => {
      await Promise.all([rescanKbIpc(), aiKb?.scan()]);
    },
    events,
  }));
  // An edited cockpit.yaml applies at once: the Help menu and the KB citation prefix follow it (the
  // views read the file per call). Watched folders apply on the next start.
  watcherService.onPath((filePath) => {
    if (path.basename(filePath) !== PROJECT_CONFIG_FILE) return;
    createApplicationMenu(configService.getProject().config.links);
    setKbBundlePrefix(configService.getConfig().knowledgeBase.rootPath, configService.getConfig().knowledgeBase.additionalRoots);
  });
}

function registerAssetProtocol(): void {
  protocol.handle(ASSET_SCHEME, (request) => {
    const parsed = parseAssetUrl(request.url);
    const asset = parsed ? resolveAsset(storyboards.service(), parsed.id, parsed.name) : { status: 400 as const, headers: {} as Record<string, string> };
    if (asset.status !== 200) console.warn(`[storyboards] asset refused (${asset.status}): ${request.url}`);
    return new Response(asset.status === 200 && 'body' in asset && asset.body ? new Uint8Array(asset.body) : null, { status: asset.status, headers: asset.headers });
  });
}

app.whenReady().then(async () => {
  await initServices();
  registerAllIpc();
  registerAssetProtocol();
  createApplicationMenu(configService.getProject().config.links);
  await createWindow();

  // Defer file watcher startup so it doesn't block the initial render.
  // Chokidar's directory enumeration is I/O-heavy and can make the app
  // feel sluggish if it runs before the window is interactive.
  setTimeout(() => watcherService.start(), 1500);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  watcherService?.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

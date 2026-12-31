import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The menu module imports electron; the helper under test needs none of it (and a checkout may lack the binary).
const electron = vi.hoisted(() => ({
  Menu: { buildFromTemplate: vi.fn(), setApplicationMenu: vi.fn() },
  shell: { openExternal: vi.fn() },
  app: { getVersion: () => '1.2.3' },
  BrowserWindow: { getFocusedWindow: vi.fn(() => 'the window') },
  dialog: { showMessageBox: vi.fn() },
  nativeImage: { createFromPath: vi.fn((file: string) => ({ resize: (size: object) => ({ file, size }) })) },
}));
vi.mock('electron', () => electron);
import { createApplicationMenu, helpLinkItems } from '../../src/main/menu';
import { parseProjectConfig } from '../../src/shared/projectConfig';

describe('Help menu (SPEC-0076)', () => {
  it('helpMenuListsProjectLinks', () => {
    const { config } = parseProjectConfig(
      'links:\n  - { label: Acme Docs, url: "https://docs.acme.test" }\n  - { label: Grafana, url: "http://localhost:3000" }\n',
      '/ws/acme/cockpit.yaml',
    );
    const open = vi.fn();
    const items = helpLinkItems(config.links, open);

    expect(items.map((i) => i.type ?? i.label)).toEqual(['separator', 'Acme Docs', 'Grafana']);
    (items[1].click as () => void)();
    expect(open).toHaveBeenCalledWith('https://docs.acme.test');
  });

  it('a project without links adds nothing', () => {
    expect(helpLinkItems([])).toEqual([]);
  });
});

describe('About box (DC-0022)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  // windowIcon.test.ts proves that both paths lead to the icon once the code runs from dist/main.
  it.each([
    ['a development run', 'true', '../../src/renderer/public/icon.png'],
    ['a packaged app', '', '../renderer/icon.png'],
  ])('the About box shows the app icon in %s', (_name, devServer, icon) => {
    vi.stubEnv('DEV_SERVER', devServer);
    createApplicationMenu();
    const template = electron.Menu.buildFromTemplate.mock.calls[0][0] as { label: string; submenu: { label?: string; click: () => void }[] }[];
    template.find((m) => m.label === 'Help')!.submenu.find((i) => i.label === 'About Developer Cockpit')!.click();

    expect(electron.dialog.showMessageBox).toHaveBeenCalledWith('the window', expect.objectContaining({
      message: 'Developer Cockpit v1.2.3',
      icon: { file: path.join(__dirname, '../../src/main', icon), size: { width: 64, height: 64 } },
    }));
  });
});

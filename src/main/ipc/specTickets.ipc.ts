import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { SpecTicketsService } from '../services/SpecTicketsService';
import { SpecCli } from '../services/SpecCli';
import type { SpecAction, SpecDocument } from '../../shared/types/specTickets';

let specTicketsService: SpecTicketsService | null = null;

function getSpecTicketsService(configService: ConfigService): SpecTicketsService {
  if (!specTicketsService) {
    const root = configService.getWorkspaceRoot();
    specTicketsService = new SpecTicketsService(root, new SpecCli(root, process.execPath, configService.getProject().config.specs.cli));
  }
  return specTicketsService;
}

// Workflow actions are reachable only through these renderer IPC channels, never over the
// events (which travel only from the main process to the page).
export function registerSpecTicketsIpc(ipcMain: TrustedIpc, configService: ConfigService): void {
  ipcMain.handle('specTickets:list', async (_event, includeArchived: boolean) => {
    return getSpecTicketsService(configService).listTickets(Boolean(includeArchived));
  });

  ipcMain.handle('specTickets:get', async (_event, id: string) => {
    return getSpecTicketsService(configService).getTicket(id);
  });

  ipcMain.handle('specTickets:run', async (_event, action: SpecAction) => {
    return getSpecTicketsService(configService).runAction(action);
  });

  ipcMain.handle(
    'specTickets:saveDocument',
    async (_event, id: string, doc: SpecDocument, content: string, baseContent: string, force: boolean) => {
      return getSpecTicketsService(configService).saveDocument(id, doc, content, baseContent, Boolean(force));
    },
  );

  ipcMain.handle('specTickets:draftGate', async (_event, id: string, doc: SpecDocument, content: string) => {
    return getSpecTicketsService(configService).draftGate(id, doc, content);
  });

  ipcMain.handle(
    'specTickets:toggleTask',
    async (_event, id: string, taskId: string, done: boolean, baseContent: string, force: boolean) => {
      return getSpecTicketsService(configService).toggleTask(id, taskId, Boolean(done), baseContent, Boolean(force));
    },
  );

  ipcMain.handle('specTickets:logTail', async (_event, id: string, log: string) => {
    return getSpecTicketsService(configService).logTail(id, log);
  });
}

/** Drops the cached service, so the next call builds it on the current workspace (DC-0002). */
export function resetSpecTicketsIpc(): void {
  specTicketsService = null;
}

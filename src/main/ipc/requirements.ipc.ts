import type { TrustedIpc } from '../security/trustedIpc';
import type { ConfigService } from '../services/ConfigService';
import { RequirementsService } from '../services/RequirementsService';

let reqService: RequirementsService | null = null;

function getReqService(configService: ConfigService): RequirementsService {
  if (!reqService) {
    reqService = new RequirementsService(configService.getKnowledgeBasePath());
  }
  return reqService;
}

export function registerRequirementsIpc(ipcMain: TrustedIpc, configService: ConfigService): void {
  ipcMain.handle('requirements:getCapabilities', async () => {
    return getReqService(configService).getCapabilities();
  });

  ipcMain.handle('requirements:getUseCases', async () => {
    return getReqService(configService).getUseCases();
  });

  ipcMain.handle('requirements:getFunctionalRequirements', async () => {
    return getReqService(configService).getFunctionalRequirements();
  });

  ipcMain.handle('requirements:getNonFunctionalRequirements', async () => {
    return getReqService(configService).getNonFunctionalRequirements();
  });

  ipcMain.handle('requirements:getActors', async () => {
    return getReqService(configService).getActors();
  });
}

/** Drops the cached service, so the next call builds it on the current workspace (DC-0002). */
export function resetRequirementsIpc(): void {
  reqService = null;
}

import { KbService } from './services/KbService';
import type { KbRoot } from '../shared/types/kb';

/** One part of the main process that moves to the new workspace (DC-0002). */
export interface SwitchStep {
  name: string;
  run: () => void | Promise<void>;
}

/**
 * Runs the switch steps in order, best effort: a step that fails is logged and the next one still
 * runs, so a watcher that cannot start does not keep the page on the old workspace. Never throws.
 */
export async function runSwitchSteps(steps: SwitchStep[], log: (line: string) => void = (line) => console.warn(line)): Promise<void> {
  for (const step of steps) {
    try {
      await step.run();
    } catch (err) {
      log(`[workspaces] ${step.name} failed after the switch: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

/** What the main process moves to the new workspace, each bound to the config already saved. */
export interface SwitchTargets {
  /** Drops the IPC caches bound to the old root (fs, Git, KB, requirements, spec tickets). */
  resetCaches: () => void;
  /** Points the file watcher at the new root and its watch paths. */
  retargetWatcher: () => void | Promise<void>;
  reconfigureStoryboards: () => void | Promise<void>;
  /** Gives the AI assistant the new workspace's knowledge base. */
  retargetAssistantKb: () => void;
  /** The knowledge-base citation prefix. */
  setKbPrefix: () => void;
  /** The application menu with the new project's Help links. */
  rebuildMenu: () => void;
  /** Reloads the window's page; runs once, after everything else has moved. */
  reload: () => void;
}

/** The switch steps in the order they must run (DC-0002): every service first, the page reload last. */
export function switchSteps(t: SwitchTargets): SwitchStep[] {
  return [
    { name: 'caches', run: t.resetCaches },
    { name: 'watcher', run: t.retargetWatcher },
    { name: 'storyboards', run: t.reconfigureStoryboards },
    { name: 'assistant KB', run: t.retargetAssistantKb },
    { name: 'KB prefix', run: t.setKbPrefix },
    { name: 'menu', run: t.rebuildMenu },
    { name: 'reload', run: t.reload },
  ];
}

/**
 * The assistant's knowledge base for the given roots: a new, unscanned service when they differ from
 * the current one's, else null (keep the current one).
 */
export function nextAssistantKb(current: KbService | null, kbPath: string, additionalRoots: KbRoot[]): KbService | null {
  const next = new KbService(kbPath, additionalRoots);
  return current && current.searchPath === next.searchPath ? null : next;
}

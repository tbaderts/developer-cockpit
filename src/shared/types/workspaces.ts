/** One repository the cockpit can switch to (SPEC-0086). */
export interface WorkspaceEntry {
  /** Absolute folder path. */
  path: string;
  /** `cockpit.yaml` → `project.name`, else the folder name. */
  name: string;
  /** GitHub `owner/name` from the `origin` remote; '' when there is none or it is not on GitHub. */
  repo: string;
  /** False when the folder no longer exists; such an entry cannot be picked. */
  available: boolean;
  /** Listed in Settings (`general.workspaces`), rather than only found next to the current one. */
  saved: boolean;
  /** The workspace the cockpit is open on. */
  current: boolean;
}

/** `workspaces:select`: `ok: false` with the reason when the path is not one of the listed, available entries. */
export interface WorkspaceSelectResult {
  ok: boolean;
  /** pinned: COCKPIT_WORKSPACE_ROOT is set; save_failed: the settings file could not be written. */
  code?: 'invalid' | 'unavailable' | 'pinned' | 'save_failed';
  message?: string;
}

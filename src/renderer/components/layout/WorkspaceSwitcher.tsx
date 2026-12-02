import React, { useEffect, useRef, useState } from 'react';
import { FolderGit2 } from 'lucide-react';
import { useConfigStore } from '@/stores/config';
import { cn } from '@/lib/utils';
import type { WorkspaceEntry } from '@shared/types/workspaces';

/**
 * The workspace selector in the status bar (SPEC-0086): the repositories the cockpit can open, each
 * with its project name and GitHub `owner/name`. Switching asks first, because the page reloads
 * on the new workspace (DC-0002).
 */
export function WorkspaceSwitcher() {
  const workspaceRoot = useConfigStore((s) => s.config.general.workspaceRoot);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<WorkspaceEntry[] | null>(null);
  const [pending, setPending] = useState<WorkspaceEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void window.cockpit.workspaces
      .list()
      .then((l) => active && setList(l))
      .catch(() => active && setList([]));
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      active = false;
      document.removeEventListener('mousedown', close);
    };
  }, [open]);

  const current = list?.find((w) => w.current);
  const label = current ? current.name : workspaceRoot.split(/[/\\]/).filter(Boolean).pop() || workspaceRoot;

  const switchTo = async (w: WorkspaceEntry) => {
    setError(null);
    try {
      const res = await window.cockpit.workspaces.select(w.path);
      setPending(null);
      if (!res.ok) setError(res.message ?? 'Could not switch.');
      // On success the main process moves to the new workspace and reloads this page (DC-0002);
      // closing the panel keeps it from hanging if the reload step failed.
      else setOpen(false);
    } catch (err) {
      setPending(null);
      setError(`Could not switch: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        aria-label={`Workspace: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={workspaceRoot}
        onClick={() => {
          setOpen(!open);
          setPending(null);
          setError(null);
        }}
        className="flex max-w-80 items-center gap-1.5 rounded px-1.5 hover:bg-accent hover:text-foreground"
      >
        <FolderGit2 aria-hidden className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
        {current?.repo && <span className="truncate text-muted-foreground/70">{current.repo}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Switch workspace"
          className="absolute bottom-7 right-0 z-50 w-96 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {list === null && <p className="px-2 py-1.5 text-xs text-muted-foreground">Loading…</p>}
          {list?.map((w) => (
            <button
              key={w.path}
              title={w.path}
              disabled={w.current || !w.available}
              onClick={() => {
                setError(null);
                setPending(w);
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs',
                w.current || !w.available ? 'cursor-default opacity-70' : 'hover:bg-accent',
                pending?.path === w.path && 'bg-accent',
              )}
            >
              <FolderGit2 aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">{w.name}</span>
                <span className="block truncate text-muted-foreground">{w.repo || w.path}</span>
              </span>
              {w.current && <span className="text-[10px] text-muted-foreground">current</span>}
              {!w.available && <span className="rounded border border-border px-1.5 text-[10px]">unavailable</span>}
            </button>
          ))}

          {pending && (
            <div className="mt-1 border-t border-border px-2 pt-2 pb-1 text-xs">
              <p className="mb-2">{`Switch to ${pending.name}? The view reloads on it.`}</p>
              <div className="flex justify-end gap-2">
                <button className="rounded px-2 py-1 hover:bg-accent" onClick={() => setPending(null)}>
                  Cancel
                </button>
                <button className="rounded bg-primary px-2 py-1 text-primary-foreground hover:opacity-90" onClick={() => void switchTo(pending)}>
                  Switch
                </button>
              </div>
            </div>
          )}
          {error && <p className="px-2 py-1.5 text-xs text-red-600 dark:text-red-400">{error}</p>}
        </div>
      )}
    </div>
  );
}

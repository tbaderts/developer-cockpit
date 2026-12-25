import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import type { GitStatus, GitStatusFile } from '@shared/types/git';

interface ChangedFilesProps {
  status: GitStatus;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  M: { label: 'M', className: 'bg-card text-warning border-warning/50' },
  A: { label: 'A', className: 'bg-card text-success border-success/50' },
  D: { label: 'D', className: 'bg-card text-destructive border-destructive/50' },
  R: { label: 'R', className: 'bg-card text-info border-info/50' },
  C: { label: 'C', className: 'bg-card text-highlight border-highlight/50' },
  U: { label: 'U', className: 'bg-card text-warning border-warning/50' },
  '?': { label: '?', className: 'bg-card text-muted-foreground border-muted-foreground/50' },
  '!': { label: '!', className: 'bg-card text-muted-foreground border-muted-foreground/50' },
};

function FileEntry({
  file,
  selected,
  onClick,
}: {
  file: GitStatusFile;
  selected: boolean;
  onClick: () => void;
}) {
  const style = STATUS_STYLES[file.status] || STATUS_STYLES['?'];
  return (
    <button
      className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-accent/60 ${
        selected ? 'bg-accent' : ''
      }`}
      onClick={onClick}
    >
      <Badge variant="outline" className={`h-5 w-5 justify-center p-0 text-xs ${style.className}`}>
        {style.label}
      </Badge>
      <span className="truncate font-mono text-xs">{file.path}</span>
    </button>
  );
}

function FileSection({
  title,
  files,
  selectedPath,
  onSelect,
}: {
  title: string;
  files: GitStatusFile[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <div className="mb-3">
      <h4 className="mb-1 px-2 text-xs font-medium uppercase text-muted-foreground">
        {title} ({files.length})
      </h4>
      {files.map((file) => (
        <FileEntry
          key={file.path}
          file={file}
          selected={selectedPath === file.path}
          onClick={() => onSelect(file.path)}
        />
      ))}
    </div>
  );
}

export function ChangedFiles({ status, selectedPath, onSelect }: ChangedFilesProps) {
  const totalChanges =
    status.staged.length + status.unstaged.length + status.untracked.length + status.conflicted.length;

  if (totalChanges === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No changed files
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-2">
        <FileSection title="Staged" files={status.staged} selectedPath={selectedPath} onSelect={onSelect} />
        <FileSection title="Unstaged" files={status.unstaged} selectedPath={selectedPath} onSelect={onSelect} />
        <FileSection title="Untracked" files={status.untracked} selectedPath={selectedPath} onSelect={onSelect} />
        <FileSection title="Conflicted" files={status.conflicted} selectedPath={selectedPath} onSelect={onSelect} />
      </div>
    </ScrollArea>
  );
}

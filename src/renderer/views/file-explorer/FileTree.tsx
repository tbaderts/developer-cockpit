import React, { useState, useEffect } from 'react';
import { ChevronRight, ChevronDown, File, Folder } from 'lucide-react';
import type { FsEntry, FsResult } from '@shared/types/fs';
import { cn } from '@/lib/utils';

interface FileTreeProps {
  rootPath: string;
  onFileSelect: (path: string) => void;
}

/** Why a folder cannot be shown. */
function Refusal({ message, indent }: { message: string; indent?: number }) {
  return <p role="alert" className="px-3 py-1 text-xs text-muted-foreground" style={indent ? { paddingLeft: `${indent}px` } : undefined}>{message}</p>;
}

export function FileTree({ rootPath, onFileSelect }: FileTreeProps) {
  const [result, setResult] = useState<FsResult<FsEntry[]> | null>(null);

  useEffect(() => {
    let current = true;
    setResult(null);
    void window.cockpit.fs.readDir(rootPath).then((r) => { if (current) setResult(r); });
    return () => { current = false; };
  }, [rootPath]);

  if (!result) {
    return <p className="px-3 py-2 text-xs text-muted-foreground">Loading...</p>;
  }

  if (!result.ok) return <Refusal message={result.message} />;

  if (result.value.length === 0) {
    return <p className="px-3 py-2 text-xs text-muted-foreground">Empty directory</p>;
  }

  return (
    <div className="space-y-0.5">
      {result.value.map((entry) => (
        <FileTreeNode key={entry.path} entry={entry} onFileSelect={onFileSelect} depth={0} />
      ))}
    </div>
  );
}

function FileTreeNode({
  entry,
  onFileSelect,
  depth,
}: {
  entry: FsEntry;
  onFileSelect: (path: string) => void;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FsResult<FsEntry[]> | null>(null);

  const toggle = async () => {
    if (!entry.isDirectory) {
      onFileSelect(entry.path);
      return;
    }
    // A folder that could not be read is asked for again when it is opened again.
    if (!expanded && !children?.ok) setChildren(await window.cockpit.fs.readDir(entry.path));
    setExpanded(!expanded);
  };

  return (
    <div>
      <button
        onClick={toggle}
        className={cn(
          'flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-sm hover:bg-accent',
        )}
        style={{ paddingLeft: `${depth * 16 + 4}px` }}
      >
        {entry.isDirectory ? (
          expanded ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />
        ) : (
          <span className="w-3" />
        )}
        {entry.isDirectory ? (
          <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <File className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <span className="truncate">{entry.name}</span>
      </button>
      {expanded && children && !children.ok && <Refusal message={children.message} indent={(depth + 1) * 16 + 20} />}
      {expanded && children?.ok && children.value.length > 0 && (
        <div>
          {children.value.map((child) => (
            <FileTreeNode key={child.path} entry={child} onFileSelect={onFileSelect} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

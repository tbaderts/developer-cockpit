import React, { useCallback } from 'react';
import Editor from '@monaco-editor/react';
import '@/lib/monaco';
import { useEditorFontSize } from '@/hooks/useEditorFontSize';
import { useEditorTheme } from '@/hooks/useEditorTheme';
import type { SpecFile, SpecValidationResult } from '@shared/types/specs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Save, CheckCircle, AlertCircle } from 'lucide-react';

interface SpecEditorProps {
  file: SpecFile;
  content: string;
  dirty: boolean;
  validation: SpecValidationResult | null;
  onContentChange: (content: string) => void;
  onSave: () => void;
}

export function SpecEditor({ file, content, dirty, validation, onContentChange, onSave }: SpecEditorProps) {
  const fontSize = useEditorFontSize();
  const editorTheme = useEditorTheme();
  const language = file.extension === '.avsc' ? 'json' : 'yaml';

  const handleChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        onContentChange(value);
      }
    },
    [onContentChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (dirty) onSave();
      }
    },
    [dirty, onSave],
  );

  return (
    <div className="flex flex-1 flex-col" onKeyDown={handleKeyDown}>
      {/* Toolbar */}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <span className="text-sm font-medium text-foreground">{file.name}</span>
        {dirty && (
          <Badge variant="outline" className="text-warning border-warning">
            Modified
          </Badge>
        )}
        <div className="flex-1" />
        {validation && (
          validation.valid ? (
            <Badge variant="outline" className="text-success border-success">
              <CheckCircle className="mr-1 h-3 w-3" />
              Valid
            </Badge>
          ) : (
            <Badge variant="outline" className="text-destructive border-destructive">
              <AlertCircle className="mr-1 h-3 w-3" />
              {validation.errors.length} error{validation.errors.length !== 1 ? 's' : ''}
            </Badge>
          )
        )}
        <Button size="sm" variant="outline" disabled={!dirty} onClick={onSave}>
          <Save className="mr-1 h-3.5 w-3.5" />
          Save
        </Button>
      </div>

      {/* Validation errors */}
      {validation && !validation.valid && (
        <div className="border-b border-border bg-destructive/10 px-4 py-2">
          {validation.errors.map((err, i) => (
            <p key={i} className="text-xs text-destructive">{err}</p>
          ))}
        </div>
      )}

      {/* Monaco Editor */}
      <div className="flex-1">
        <Editor
          height="100%"
          language={language}
          value={content}
          onChange={handleChange}
          theme={editorTheme}
          options={{
            minimap: { enabled: false },
            fontSize,
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            tabSize: 2,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}

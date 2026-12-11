import { useConfigStore } from '@/stores/config';
import { editorFontSize } from '@shared/types/config';

/** The Monaco editors' font size from General → Font Size (DC-0009); re-renders when a save changes it. */
export function useEditorFontSize(): number {
  return useConfigStore((s) => editorFontSize(s.config.general.fontSize));
}

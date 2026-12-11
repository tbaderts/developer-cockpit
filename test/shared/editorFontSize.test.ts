import { describe, it, expect } from 'vitest';
import { editorFontSize, EDITOR_FONT_SIZE } from '../../src/shared/types/config';

describe('editorFontSize (DC-0009)', () => {
  it('accepts 10–24 and falls back to 14', () => {
    expect(EDITOR_FONT_SIZE).toEqual({ min: 10, max: 24, fallback: 14 });
    expect(editorFontSize(18)).toBe(18);
    expect(editorFontSize(10)).toBe(10);
    expect(editorFontSize(24)).toBe(24);
    for (const bad of [5, 9, 25, 30, 13.5, Number.NaN, '18', undefined, null]) expect(editorFontSize(bad)).toBe(14);
  });
});

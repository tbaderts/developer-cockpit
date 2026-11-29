import { describe, expect, it } from 'vitest';
import { identityOf, kbChatSystem } from '../../src/main/ai/prompts';
import { parseProjectConfig } from '../../src/shared/projectConfig';

describe('kbChatSystem', () => {
  it('names the main root, and the additional roots with their own prefix', () => {
    const { config } = parseProjectConfig('project: { name: Shop }\nknowledgeBase: { root: handbook, additionalRoots: [openwiki] }\n', 'cockpit.yaml');
    const prompt = kbChatSystem(identityOf(config));
    expect(prompt).toContain('written as handbook/<path>.');
    expect(prompt).toContain('also includes openwiki; cite their documents by their own prefix (openwiki/<path>)');
  });

  it('says nothing about additional roots when there are none', () => {
    const { config } = parseProjectConfig('knowledgeBase: { root: handbook }\n', 'cockpit.yaml');
    expect(kbChatSystem(identityOf(config))).not.toContain('also includes');
  });
});

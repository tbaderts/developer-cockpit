import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { SpecsService } from '../../src/main/services/SpecsService';
import { DEFAULT_CONFIG } from '../../src/shared/types/config';

/** The contract paths of the fixture workspace (the defaults name none since SPEC-0076). */
const SPECS = { ...DEFAULT_CONFIG.specs, openApiPaths: ['shop-contracts/src/main/openapi'], avroPaths: ['shop-contracts/src/main/avro'] };

/** A workspace with a few contract files under shop-contracts and a decoy under another module's folder (shop-api). */
function contractsWorkspace(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-contracts-'));
  const put = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  put('shop-contracts/src/main/openapi/shop-checkout-api.yml', 'openapi: 3.0.0\n');
  put('shop-contracts/src/main/openapi/schema.yaml', 'openapi: 3.0.0\n');
  put('shop-contracts/src/main/openapi/README.md', '# not a contract\n');
  put('shop-contracts/src/main/avro/Currency.avsc', '{"type":"enum","name":"Currency","symbols":["EUR"]}');
  put('shop-contracts/src/main/avro-old/Old.avsc', '{}');
  put('shop-api/src/main/openapi/stale.yml', 'openapi: 3.0.0\n');
  put('shop-api/src/main/avro/Stale.avsc', '{}');
  return root;
}

describe('SpecsService on shop-contracts', () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it('discovers shop-contracts files with the configured paths', () => {
    root = contractsWorkspace();
    const files = new SpecsService(root, SPECS).discoverFiles();

    expect(files.map((f) => [f.relativePath, f.type]).sort()).toEqual([
      ['shop-contracts/src/main/avro/Currency.avsc', 'avro'],
      ['shop-contracts/src/main/openapi/schema.yaml', 'openapi'],
      ['shop-contracts/src/main/openapi/shop-checkout-api.yml', 'openapi'],
    ]);
    expect(files.some((f) => f.relativePath.startsWith('shop-api/'))).toBe(false);
  });

  it('parses domain entities from the fixture contracts (DC-0010)', () => {
    root = contractsWorkspace();
    fs.writeFileSync(
      path.join(root, 'shop-contracts/src/main/openapi/shop-checkout-api.yml'),
      ['openapi: 3.0.0', 'info: { title: Checkout, version: "1" }', 'paths: {}', 'components:', '  schemas:', '    CartCreateCmd:', '      type: object', '      properties:', '        sku: { type: string }', ''].join('\n'),
    );
    const entities = new SpecsService(root, SPECS).parseEntities();

    expect(new Set(entities.map((e) => e.source))).toEqual(new Set(['openapi', 'avro']));
    expect(entities.some((e) => e.name === 'CartCreateCmd')).toBe(true);
    expect(entities.find((e) => e.name === 'Currency')).toMatchObject({ kind: 'enum' });
  });

  it('refuses to save outside the contract folders', () => {
    root = contractsWorkspace();
    const svc = new SpecsService(root, SPECS);
    const abs = (rel: string) => path.join(root!, rel);
    const before = (rel: string) => fs.readFileSync(abs(rel), 'utf8');

    const refused = [
      'shop-contracts/src/main/avro-old/Old.avsc',          // sibling folder sharing the prefix
      'shop-api/src/main/openapi/stale.yml',               // another workspace folder
      'shop-contracts/src/main/openapi/README.md',          // not a contract file
    ];
    for (const rel of refused) {
      const content = before(rel);
      expect(() => svc.writeFile(abs(rel), 'changed'), rel).toThrow();
      expect(before(rel), rel).toBe(content);
    }
    const outside = path.join(os.tmpdir(), `cockpit-outside-${process.pid}.yml`);
    expect(() => svc.writeFile(outside, 'changed')).toThrow();
    expect(fs.existsSync(outside)).toBe(false);

    // A contract folder configured outside the workspace is not a way out of it.
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-outside-dir-'));
    fs.writeFileSync(path.join(outsideDir, 'x.yml'), 'orig');
    const escaping = new SpecsService(root!, { ...SPECS, openApiPaths: [outsideDir] });
    expect(() => escaping.writeFile(path.join(outsideDir, 'x.yml'), 'changed')).toThrow(/outside workspace/);
    expect(fs.readFileSync(path.join(outsideDir, 'x.yml'), 'utf8')).toBe('orig');
    fs.rmSync(outsideDir, { recursive: true, force: true });

    svc.writeFile(abs('shop-contracts/src/main/openapi/shop-checkout-api.yml'), 'openapi: 3.1.0\n');
    expect(before('shop-contracts/src/main/openapi/shop-checkout-api.yml')).toBe('openapi: 3.1.0\n');
  });
});

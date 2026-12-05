import * as fs from 'fs';
import * as path from 'path';
import type { KeyCrypto } from '../../ai/KeyStore';
import type { CiTokenSetResult } from '../../../shared/types/ci';

const TOKEN_FILE = 'ci-token.json';
const MAX_TOKEN_LENGTH = 4096;

interface TokenFile {
  version: 1;
  github?: string;
}

const STORAGE_FAILED: CiTokenSetResult = {
  ok: false,
  code: 'storage-failed',
  message: 'The token file could not be read or written, so nothing was changed. See the log for details.',
};

/**
 * The CI provider token, encrypted at rest with the same `KeyCrypto` seam as the AI keys (DC-0003,
 * following SPEC-0063's KeyStore). The file holds only ciphertext; nothing here throws, and no
 * message or log line ever contains the token.
 */
export class CiTokenStore {
  private readonly file: string;

  constructor(
    private readonly dir: string,
    private readonly crypto: KeyCrypto,
    private readonly log: (msg: string) => void = console.warn,
  ) {
    this.file = path.join(dir, TOKEN_FILE);
  }

  isAvailable(): boolean {
    try {
      return this.crypto.isAvailable();
    } catch {
      return false;
    }
  }

  has(): boolean {
    return Boolean(this.read()?.github);
  }

  /** The decrypted token, or undefined when none is saved or it cannot be decrypted here. */
  get(): string | undefined {
    const cipher = this.read()?.github;
    if (!cipher) return undefined;
    try {
      return this.crypto.decrypt(Buffer.from(cipher, 'base64'));
    } catch {
      this.log('[ci] could not decrypt the saved token (saved on another machine or account?); set it again in Settings → CI');
      return undefined;
    }
  }

  set(token: string): CiTokenSetResult {
    const value = typeof token === 'string' ? token.trim() : '';
    if (!value || value.length > MAX_TOKEN_LENGTH || /[\r\n]/.test(value)) {
      return { ok: false, code: 'invalid', message: `The token must be 1–${MAX_TOKEN_LENGTH} characters on one line.` };
    }
    if (!this.isAvailable()) {
      return { ok: false, code: 'encryption-unavailable', message: 'OS encryption is unavailable, so the token cannot be stored safely. Use the gh CLI instead.' };
    }
    let cipher: string;
    try {
      cipher = this.crypto.encrypt(value).toString('base64');
    } catch {
      return { ok: false, code: 'encryption-unavailable', message: 'The token could not be encrypted. Use the gh CLI instead.' };
    }
    const data = this.read();
    if (!data) return STORAGE_FAILED;
    data.github = cipher;
    return this.write(data) ? { ok: true } : STORAGE_FAILED;
  }

  clear(): CiTokenSetResult {
    const data = this.read();
    if (!data) return STORAGE_FAILED;
    if (!data.github) return { ok: true };
    delete data.github;
    return this.write(data) ? { ok: true } : STORAGE_FAILED;
  }

  /** The token file, or null when it exists but cannot be read or parsed (never treated as empty). */
  private read(): TokenFile | null {
    let raw: string;
    try {
      raw = fs.readFileSync(this.file, 'utf-8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { version: 1 };
      this.log(`[ci] the token file could not be read (${(err as NodeJS.ErrnoException).code ?? 'error'}); it is left untouched`);
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<TokenFile>;
      return typeof parsed.github === 'string' && parsed.github ? { version: 1, github: parsed.github } : { version: 1 };
    } catch {
      this.log('[ci] the token file could not be read (not valid JSON); it is left untouched');
      return null;
    }
  }

  /** Atomic write (temp file + rename), owner-only where the OS supports it. Never throws. */
  private write(data: TokenFile): boolean {
    const tmp = `${this.file}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmp, this.file);
      return true;
    } catch (err) {
      this.log(`[ci] the token file could not be written (${(err as NodeJS.ErrnoException).code ?? 'error'}); nothing was changed`);
      try {
        if (fs.statSync(tmp).isFile()) fs.rmSync(tmp, { force: true });
      } catch {
        // no temp file left behind
      }
      return false;
    }
  }
}

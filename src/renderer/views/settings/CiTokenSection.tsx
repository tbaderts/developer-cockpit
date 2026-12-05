import React, { useCallback, useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { CiAuthSource, CiTokenSetResult, CiTokenStatus } from '@shared/types/ci';

const SOURCE_TEXT: Record<CiAuthSource, string> = {
  token: 'the saved token',
  gh: 'the gh CLI login (gh auth token)',
  none: 'no token: public repositories only, 60 requests per hour',
};

/**
 * Settings → Source Control → CI token (DC-0003): a GitHub token for the Builds view, encrypted by
 * the main process with the OS account and never shown again. Without one the cockpit uses the
 * `gh` CLI's login, else no token.
 */
export function CiTokenSection() {
  const [status, setStatus] = useState<CiTokenStatus | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await window.cockpit.ci.token.status());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = async (call: () => Promise<CiTokenSetResult>) => {
    try {
      const res = await call();
      setError(res.ok ? null : res.message ?? 'The token could not be changed.');
    } catch {
      setError('The token could not be changed.');
    }
    await load();
  };

  const save = async () => {
    const token = value.trim();
    if (!token) return;
    setValue(''); // the token never stays in the form, whatever the result
    await apply(() => window.cockpit.ci.token.set(token));
  };

  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div>
        <p className="text-sm font-medium">CI token (GitHub)</p>
        <p className="text-xs text-muted-foreground">
          Used by the Builds view. Encrypted with your OS account and never shown again. A fine-grained token with read access to
          Actions is enough.
        </p>
      </div>
      {status && !status.encryptionAvailable && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          OS encryption is unavailable on this system, so a token cannot be saved here. Log in with the gh CLI instead.
        </p>
      )}
      <div className="flex items-center gap-2">
        <Label htmlFor="ci-token" className="w-24 shrink-0">
          GitHub
        </Label>
        <Input
          id="ci-token"
          type="password"
          autoComplete="off"
          placeholder={status?.saved ? 'Replace the saved token…' : 'Paste a token…'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void save()}
          aria-label="GitHub token"
        />
        <Button size="sm" onClick={() => void save()} disabled={!value.trim()} aria-label="Save GitHub token">
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={() => void apply(() => window.cockpit.ci.token.clear())} disabled={!status?.saved} aria-label="Clear GitHub token">
          Clear
        </Button>
      </div>
      {error && (
        <p className="text-xs text-red-600 dark:text-red-400" data-testid="ci-token-error">
          {error}
        </p>
      )}
      {status && (
        <p className="text-xs text-muted-foreground" data-testid="ci-token-source">
          The Builds view uses: {SOURCE_TEXT[status.source]}.
        </p>
      )}
    </div>
  );
}

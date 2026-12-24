import React, { useEffect, useState } from 'react';
import type { SpecLogTail, SpecTicketSummary, SpecVerifyCommand, SpecVerifyRunning } from '@shared/types/specTickets';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/utils';
import { commandTimes, finished, formatDuration, queued, shownProgress, stepLine, stepName, summaryLine } from '@/lib/verify-progress';

const LOG_POLL_MS = 2000;

/** Status-rail card: where the ticket's verification is. Nothing when there is none in progress. */
export function VerifyProgress({ ticket }: { ticket: SpecTicketSummary }) {
  const v = shownProgress(ticket);
  const now = useNow(v !== null && v.state !== 'interrupted');
  if (!v) return null;
  const interrupted = v.state === 'interrupted';
  return (
    <section aria-label="Verify progress" className={cn('space-y-3 rounded-md border p-4 text-xs', interrupted && 'border-destructive')}>
      <div>
        <h3 className="text-sm font-semibold">Verify progress</h3>
        {interrupted ? (
          <p className="text-destructive">
            Interrupted: the run's process is gone. {!v.running.length && `Stopped at the ${stepName(v)}. `}Run spec verify again.
          </p>
        ) : (
          <p className="text-muted-foreground">Step {stepLine(v, now)}</p>
        )}
        {v.note && <p className="break-words">{v.note}</p>}
      </div>
      {v.running.map((c) => (
        <div key={c.index} className="space-y-1">
          <div className="font-medium">{c.index} of {c.total} · {c.module}</div>
          <div className="break-words font-mono">{c.command}</div>
          {interrupted ? (
            <div className="text-muted-foreground">Stopped here{c.startedAt && `, started ${new Date(c.startedAt).toLocaleTimeString()}`}</div>
          ) : (
            <>
              <div className="tabular-nums text-muted-foreground">{commandTimes(c, now)}</div>
              <LogTail ticketId={ticket.id} command={c} />
            </>
          )}
        </div>
      ))}
      <CommandList title={interrupted ? 'Not run' : 'Queued'} commands={queued(v)} />
      {v.state === 'running' && <CommandList title="Finished" commands={finished(v)} />}
    </section>
  );
}

function CommandList({ title, commands }: { title: string; commands: SpecVerifyCommand[] }) {
  if (!commands.length) return null;
  return (
    <div>
      <h4 className="font-medium">{title}</h4>
      <ul aria-label={title} className="text-muted-foreground">
        {commands.map((c) => (
          <li key={c.index} className="break-words">
            {c.index} · {c.module} · <span className="font-mono">{c.command}</span>
            {c.exitCode !== null && (
              <span className={cn(c.exitCode !== 0 && 'text-destructive')}> · exit {c.exitCode}, {formatDuration(c.seconds)}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The last lines of a running command's log, read again every 2 s while shown. */
function LogTail({ ticketId, command }: { ticketId: string; command: SpecVerifyRunning }) {
  const { log, startedAt } = command;
  const [tail, setTail] = useState<SpecLogTail | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setTail(null);
    const read = async () => {
      const next = await window.cockpit.specTickets
        .logTail(ticketId, log)
        .catch((e: unknown): SpecLogTail => ({ ok: false, message: e instanceof Error ? e.message : String(e) }));
      if (!active) return; // the command changed or the card is gone
      setTail(next);
      timer = setTimeout(read, LOG_POLL_MS); // after the answer, so that reads never overlap
    };
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [ticketId, log, startedAt]);

  if (!tail) return null;
  if (!tail.ok) return <p className="text-muted-foreground">Log not shown: {tail.message}</p>;
  return (
    <pre aria-label={`Log of command ${command.index}`} className="max-h-64 overflow-auto rounded bg-muted p-2 text-[10px] leading-4">
      {tail.lines.join('\n')}
    </pre>
  );
}

/** One line for a table row; nothing when no verification is in progress. */
export function VerifySummary({ ticket }: { ticket: SpecTicketSummary }) {
  const v = shownProgress(ticket);
  const now = useNow(v !== null && v.state !== 'interrupted');
  if (!v) return null;
  return (
    <div className={cn('mt-0.5 whitespace-nowrap text-xs tabular-nums', v.state === 'interrupted' ? 'text-destructive' : 'text-muted-foreground')}>
      verify {summaryLine(v, now)}
    </div>
  );
}

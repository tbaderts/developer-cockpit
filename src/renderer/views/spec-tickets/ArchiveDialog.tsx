import React from 'react';
import type { SpecTicketSummary } from '@shared/types/specTickets';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface ArchiveDialogProps {
  ticket: SpecTicketSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** The spec CLI has no command that undoes an archive, so it needs this confirmation. */
export function ArchiveDialog({ ticket, open, onOpenChange, onConfirm }: ArchiveDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive {ticket.id}</DialogTitle>
        </DialogHeader>
        <p className="text-sm">Archive {ticket.id} — {ticket.title}?</p>
        <p className="text-xs text-muted-foreground">
          The ticket&apos;s folder moves to specs/archive and becomes read-only. Its verify logs are deleted. The
          cockpit cannot undo this.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={onConfirm}>Archive ticket</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

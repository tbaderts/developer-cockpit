import React from 'react';
import type { SpecTicketSummary } from '@shared/types/specTickets';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

interface RequestChangesDialogProps {
  ticket: SpecTicketSummary;
  user: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feedback: string;
  onFeedbackChange: (feedback: string) => void;
  onConfirm: () => void;
}

/** The other answer to a stage that awaits approval: back to its author, with feedback. */
export function RequestChangesDialog({ ticket, user, open, onOpenChange, feedback, onFeedbackChange, onConfirm }: RequestChangesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request changes to the {ticket.awaiting} of {ticket.id}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="request-changes-feedback">Feedback</Label>
          <textarea
            id="request-changes-feedback"
            className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
            value={feedback}
            onChange={(e) => onFeedbackChange(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          The stage goes back to its author, not approved. This is recorded in the ticket log as requested by{' '}
          {user || 'your git user.name'}; line breaks are joined into one line.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!feedback.trim()} onClick={onConfirm}>Send back</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import React from 'react';
import type { DomainEntity } from '@shared/types/specs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface EntityCardProps {
  entity: DomainEntity;
}

const KIND_COLORS: Record<string, string> = {
  record: 'text-info border-info',
  enum: 'text-highlight border-highlight',
  command: 'text-warning border-warning',
};

const SOURCE_COLORS: Record<string, string> = {
  openapi: 'text-success border-success',
  avro: 'text-info border-info',
};

export function EntityCard({ entity }: EntityCardProps) {
  const isEnum = entity.kind === 'enum';

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <CardTitle className="text-base">{entity.name}</CardTitle>
        </div>
        <div className="flex gap-1.5">
          <Badge variant="outline" className={KIND_COLORS[entity.kind] || ''}>
            {entity.kind}
          </Badge>
          <Badge variant="outline" className={SOURCE_COLORS[entity.source] || ''}>
            {entity.source}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex-1">
        {isEnum ? (
          <div className="text-sm text-muted-foreground">
            {entity.fields.map((f, i) => (
              <span key={f.name}>
                {i > 0 && ', '}
                <span className="font-medium text-highlight">{f.name}</span>
              </span>
            ))}
          </div>
        ) : (
          <div className="space-y-0.5">
            {entity.fields.slice(0, 12).map((field) => (
              <div key={field.name} className="flex items-center gap-1.5 text-xs">
                <span className="text-foreground">{field.name}</span>
                <span className="text-muted-foreground">:</span>
                {field.isRef ? (
                  <span className="font-medium text-info">{field.refTarget}</span>
                ) : (
                  <span className="text-muted-foreground">{field.type}</span>
                )}
                {field.required && (
                  <span className="text-destructive" title="Required">*</span>
                )}
              </div>
            ))}
            {entity.fields.length > 12 && (
              <p className="text-xs text-muted-foreground">
                ... +{entity.fields.length - 12} more fields
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

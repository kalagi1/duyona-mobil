import type { StoryDocument, StoryExportResult } from '../core/types';

export interface StoryExporter {
  export(documents: readonly StoryDocument[], signal: AbortSignal): Promise<readonly StoryExportResult[]>;
}

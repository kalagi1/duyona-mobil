import type { Composition } from '../core/composition';
import { validateExport, type ExportedFile } from '../export/contracts';
import type { PublishedStory } from '../viewer/model';
export type Audience = 'public' | 'close_friends';
export type PublicationRequest = Readonly<{
  requestId: string;
  composition: Composition;
  file: ExportedFile;
  audience: Audience;
}>;
export type PublicationState =
  | { status: 'idle' }
  | { status: 'uploading'; requestId: string; fraction: number }
  | { status: 'confirming'; requestId: string }
  | { status: 'published'; story: PublishedStory }
  | { status: 'failed'; requestId: string; retryable: boolean; message: string }
  | { status: 'cancelled'; requestId: string };
export interface StoryPublisher {
  publish(request: PublicationRequest, options: { signal: AbortSignal; onProgress: (fraction: number) => void }): Promise<PublishedStory>;
}
export function validatePublication(request: PublicationRequest): void {
  if (!request.requestId.trim()) throw new Error('Publication request ID is required.');
  if (!['public', 'close_friends'].includes(request.audience)) throw new Error('Invalid audience.');
  validateExport(request.composition, request.file);
}
// The backend adapter will use the existing authenticated API client. Retrying
// the same operation must reuse requestId; changing revision/audience uses a new
// ID. Success requires a server receipt, never just an upload progress callback.

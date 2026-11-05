import apiClient from '../lib/apiClient';
import { queryClient } from '../lib/queryClient';
import { createStoryDeletion } from '../lib/storyDeletion';
import { queryKeys } from './queryOptions';

export const storyDeletion = createStoryDeletion({ apiClient, queryClient, queryKey: queryKeys.stories() });

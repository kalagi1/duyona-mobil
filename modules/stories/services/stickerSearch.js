import apiClient from '../../../app/src/lib/apiClient';
import { mediaUrl } from '../../../app/src/lib/feedMediaUrl';
import { createStickerSearch } from './stickerSearchCore';
const search = createStickerSearch({ apiGet: (...args) => apiClient.get(...args), fetchImpl: (...args) => fetch(...args), endpoint: process.env.EXPO_PUBLIC_STORY_PLACES_URL || 'https://photon.komoot.io/api/' });
export async function searchMentionUsers(query, signal) { return (await search.mentions(query, signal)).map(user => ({ ...user, avatarUri: mediaUrl(user.avatarUri) || null })); }
export const searchStoryLocations = search.locations;

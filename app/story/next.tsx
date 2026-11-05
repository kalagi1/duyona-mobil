import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import StoryComposerScreen from '../../modules/stories/next/app/StoryComposerScreen';
import { isStoriesNextEnabled } from '../../modules/stories/next/navigation/featureFlag';

/** Explicit development entry; disabled builds return to the existing start. */
export default function NextStoryRoute() {
  // The existing JSX /story route is missing from the project's generated route types.
  return isStoriesNextEnabled() ? <StoryComposerScreen /> : <Redirect href={'/story' as Href} />;
}

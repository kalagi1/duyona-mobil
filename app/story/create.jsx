import { useLocalSearchParams } from 'expo-router';
import LegacyStoryCreate from '../../modules/stories/StoryCreateScreen';
import StoryComposerScreen from '../../modules/stories/next/app/StoryComposerScreen';
import { isStoriesNextEnabled, resolveStoryExperience } from '../../modules/stories/next/navigation/featureFlag';

export default function StoryCreateRoute() {
  const params = useLocalSearchParams();
  return resolveStoryExperience(isStoriesNextEnabled(), params) === 'next'
    ? <StoryComposerScreen source={params.source === 'gallery' ? 'gallery' : 'camera'} />
    : <LegacyStoryCreate />;
}

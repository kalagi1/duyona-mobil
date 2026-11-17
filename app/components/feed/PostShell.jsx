import { useFeedStyles, useFeedAppearance } from "../../src/theme/feedAppearance";
import { Pressable } from 'react-native';
import { styles as baseStyles } from './styles';
import { FEED } from '../../src/theme/feed';

export default function PostShell({ children, onPress, onLayout, inset, viewRef }) {
  const styles = useFeedStyles(baseStyles);
  const colors = useFeedAppearance();
  // Do not group descendants into one accessibility element: actions stay discoverable.
  return <Pressable ref={viewRef} accessible={false} onPress={onPress} onLayout={onLayout}
      style={({ pressed, hovered }) => [styles.postCard, { width: '100%', maxWidth: FEED.maxWidth, alignSelf: 'center', paddingHorizontal: inset }, (pressed || hovered) && { backgroundColor: colors.hover }]}>
      {children}
    </Pressable>;
}

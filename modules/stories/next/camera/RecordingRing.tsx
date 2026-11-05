import { useEffect } from 'react';
import Svg, { Circle } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { CAPTURE_LIMITS } from './config';
import { STORY_NEXT } from '../theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle), radius = 40, circumference = Math.PI * 2 * radius;
export default function RecordingRing({ recording }: { recording: boolean }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (recording) { progress.set(0); progress.set(withTiming(1, { duration: CAPTURE_LIMITS.maxDurationSeconds * 1000, easing: Easing.linear })); }
    else { cancelAnimation(progress); progress.set(0); }
    return () => cancelAnimation(progress);
  }, [recording, progress]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));
  return <Svg pointerEvents="none" width={88} height={88} style={{ position: 'absolute', left: -6, top: -6 }}>
    <AnimatedCircle cx={44} cy={44} r={radius} fill="none" stroke={STORY_NEXT.brand} strokeWidth={4} strokeDasharray={`${circumference}`} rotation={-90} origin="44, 44" animatedProps={props} />
  </Svg>;
}

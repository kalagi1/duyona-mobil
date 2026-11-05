import { View, type ViewProps } from 'react-native';
import type { ReactNode } from 'react';
import type { Transform } from './model';
// One placement implementation for interactive preview and export snapshots.
export default function ObjectFrame({ transform: t, objectWidth, width, height, children, ...props }: ViewProps & { transform: Transform; objectWidth: number; width: number; height: number; children: ReactNode }) {
  return <View {...props} style={[{ position: 'absolute', left: t.x * width - objectWidth / 2, top: t.y * height, width: objectWidth, transform: [{ translateY: '-50%' }, { scale: t.scale }, { rotate: `${t.rotation}rad` }] }, props.style]}>{children}</View>;
}

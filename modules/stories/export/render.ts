import { Platform } from 'react-native';
import { androidBlocker, needsVideoExport } from '../core/composition';
import { renderExport } from './exporter';
import { videoExportAvailable } from './native';
import { renderStill } from './still';
// Paylasma ve galeriye kaydetme ayni yoldan gecer. iOS her sahneyi kendi kodlayicisina verir.
export const renderStory: typeof renderExport = async (composition, ...rest) => {
  if (Platform.OS !== 'android') return renderExport(composition, ...rest);
  const blocker = androidBlocker(composition, videoExportAvailable());
  if (blocker) throw new Error(blocker);
  return (needsVideoExport(composition) ? renderExport : renderStill)(composition, ...rest);
};

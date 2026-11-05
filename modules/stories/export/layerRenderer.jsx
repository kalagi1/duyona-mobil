import { StaticLayerFrame } from '../editor/StoryScene';
// Uses exactly the same text/sticker/SVG content and transform frame as preview.
// The layout callback is an export-readiness gate, never a coordinate adjustment.
export default function ExportLayerRenderer({layer,ratio,onLayout,children}){
  return <StaticLayerFrame layer={layer} ratio={ratio} onLayout={onLayout}>{children}</StaticLayerFrame>;
}

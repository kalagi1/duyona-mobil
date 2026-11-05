import Svg, { Defs, G, Mask, Polyline, Rect } from 'react-native-svg';
import { drawingEraseMask } from './drawingBrushes';

export default function StoryStroke({ layer, eraserPreview }) {
  const points = (layer.points || []).map(p => p.join(',')).join(' ');
  const width = layer.strokeWidth || layer.width || 10, color = layer.color || '#FFFFFF';
  const erasures = eraserPreview?.points?.length ? [...(layer.erasures || []), drawingEraseMask(layer, eraserPreview.points, eraserPreview.radius)] : layer.erasures || [];
  const id = `erase-${String(layer.id || 'preview').replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const stroke = { points, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
  return <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${layer.size?.width || 1080} ${layer.size?.height || 1920}`}>
    {erasures.length > 0 && <Defs><Mask id={id} x="0" y="0" width="1080" height="1920" maskUnits="userSpaceOnUse">
      <Rect x="0" y="0" width="1080" height="1920" fill="#FFFFFF" />
      {erasures.map((mask, index) => <Polyline key={index} points={mask.points.map(p => p.join(',')).join(' ')} fill="none" stroke="#000000" strokeWidth={mask.radius * 2} strokeLinecap="round" strokeLinejoin="round" />)}
    </Mask></Defs>}
    <G mask={erasures.length ? `url(#${id})` : undefined}>
      {layer.brushKind === 'neon' ? <>
        <Polyline {...stroke} stroke={color} strokeWidth={width * 2.8} opacity={0.2} />
        <Polyline {...stroke} stroke={color} strokeWidth={width * 1.8} opacity={0.5} />
        <Polyline {...stroke} stroke={color} strokeWidth={width} />
        <Polyline {...stroke} stroke="#FFFFFF" strokeWidth={width * 0.35} />
      </> : <Polyline {...stroke} stroke={color} strokeWidth={width} opacity={layer.brushKind === 'marker' ? 0.38 : 1} />}
    </G>
  </Svg>;
}

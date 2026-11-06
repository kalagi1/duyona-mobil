import Svg, { Path, Rect } from 'react-native-svg';
type Frame = { x:number; y:number; width:number; height:number };
const DEFAULT_FRAMES: readonly Frame[] = [
  {x:0,y:0,width:.5,height:.5},{x:.5,y:0,width:.5,height:.5},
  {x:0,y:.5,width:.5,height:.5},{x:.5,y:.5,width:.5,height:.5},
];
// One rounded outline with shared dividers, rather than four separate squares.
export default function GridIcon({ frames=DEFAULT_FRAMES, size=28, color='white', strokeWidth=1.7 }: { frames?:readonly Frame[]; size?:number; color?:string; strokeWidth?:number }) {
  const lines=new Set<string>();
  for(const f of frames){
    if(f.x>0)lines.add(`M${4+f.x*16} ${2+f.y*20}v${f.height*20}`);
    if(f.y>0)lines.add(`M${4+f.x*16} ${2+f.y*20}h${f.width*16}`);
  }
  return <Svg pointerEvents="none" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"><Rect x={4} y={2} width={16} height={20} rx={4}/><Path d={[...lines].join(' ')}/></Svg>;
}

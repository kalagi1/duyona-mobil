import { animationFrame } from '../editor/animation';
import { Pressable, View } from 'react-native';
import type { Interaction, StickerInteraction } from './interactions';
import ObjectFrame from '../editor/ObjectFrame';
import WidgetTarget from './WidgetTarget';
import { isWidget } from '../stickers/widgets';
import { ObjectContent } from '../editor/SceneObject';
export default function StickerTargets({ items, timeMs = 0, width, height, onHold, onOpen, storyId, ownerId, own, active, onWidgetHold }: { storyId?:number;ownerId?:number;own?:boolean;active?:boolean;onWidgetHold?:(held:boolean,id?:string)=>void;items: Interaction[]; timeMs?: number; width: number; height: number; onHold: (held: boolean) => void; onOpen: (item: (Pick<StickerInteraction, 'content'> & { id?: string })) => void }) {
  return <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>{items.map(original => {
    const frame = original.animation ? animationFrame(original.animation, timeMs, original.animation.endMs ?? 60000) : null;
    if (frame?.opacity === 0) return null;
    const item = frame ? { ...original, transform: { ...original.transform, y: original.transform.y + frame.offsetY } } : original;
    const target = item.kind === 'text' ? <ObjectFrame key={item.id} pointerEvents="box-none" transform={item.transform} objectWidth={item.width * width} width={width} height={height}><ObjectContent layer={item} width={width} height={height} invisible onHold={onHold} onMention={mention => onOpen({ id: item.id, content: { kind: 'mention', userId: mention.userId, label: mention.username } })} /></ObjectFrame> : isWidget(item.content) ? storyId&&ownerId&&onWidgetHold?<WidgetTarget key={item.id} layer={{...item,content:item.content}} storyId={storyId} ownerId={ownerId} own={!!own} active={!!active} width={width} height={height} onHold={onWidgetHold}/>:null : <Pressable key={item.id} accessibilityRole={item.content.kind === 'mention' || item.content.kind === 'chain' ? 'button' : 'link'} accessibilityLabel={`${item.content.kind === 'mention' ? '@' : ''}${item.content.label}`} delayLongPress={250} onLongPress={() => onHold(true)} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)} onPress={() => onOpen(item)} style={{ position: 'absolute', width: width*item.width, height: height*item.height, left: width*(item.transform.x-item.width/2), top: height*(item.transform.y-item.height/2), transform: [{ scale: item.transform.scale },{ rotate: `${item.transform.rotation}rad` }] }} />;
    return frame ? <View key={item.id} pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: frame.opacity }}>{target}</View> : target;
  })}</View>;
}

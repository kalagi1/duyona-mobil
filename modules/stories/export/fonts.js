import * as Font from 'expo-font';
import { PhotoExportError } from './adapter.js';
const ASSETS={
  Roboto:require('../../../app/assets/fonts/Roboto-Regular.ttf'),
  'Roboto-Medium':require('../../../app/assets/fonts/Roboto-Medium.ttf'),
  'Roboto-Bold':require('../../../app/assets/fonts/Roboto-Bold.ttf'),
  TanPearl:require('../../../app/assets/fonts/TAN-Pearl-Regular.ttf'),
  StoryNeo:require('../../../app/assets/fonts/Roboto-Black.ttf'),
  StorySerif:require('../../../app/assets/fonts/Roboto-LightItalic.ttf'),
  StoryDidot:require('../../../app/assets/fonts/Roboto-Thin.ttf'),
  StoryCondensed:require('../../../app/assets/fonts/Roboto_Condensed-Bold.ttf'),
  StoryType:require('../../../app/assets/fonts/Roboto_Condensed-Regular.ttf'),
  StoryMarker:require('../../../app/assets/fonts/Roboto-BoldItalic.ttf'),
};
export async function preparePhotoFonts(layers){
  const names=new Set(layers.filter(layer=>['text','sticker'].includes(layer.type)&&layer.visible!==false&&layer.stickerType!=='emoji').map(layer=>layer.fontFamily||'Roboto'));
  await Promise.all([...names].map(async name=>{
    if(Font.isLoaded(name))return;
    if(!ASSETS[name])throw new PhotoExportError('FONT_UNAVAILABLE',`Yazı tipi yüklenemedi: ${name}`);
    await Font.loadAsync(name,ASSETS[name]);
  }));
}

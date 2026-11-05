const fs=require('node:fs'),path=require('node:path');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),RN=require('react-native-web');
const {createCameraRenderer}=require('../../tests/helpers/story-camera-render.cjs');
const {createEditorRenderer}=require('../../tests/helpers/story-editor-render.cjs');
const root=path.resolve('artifacts/story-scene-phase-041');
const glyphs=require('../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json');
const font=fs.readFileSync(path.resolve('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf')).toString('base64');
const fixture='data:image/png;base64,'+fs.readFileSync(path.join(root,'fixture-landscape.png')).toString('base64');
const device={width:393,height:852,insets:{top:59,bottom:34,left:0,right:0},mediaWidth:4032,mediaHeight:3024};
function web(node){
 if(node==null||typeof node==='boolean')return null;
 if(typeof node==='string'||typeof node==='number')return node;
 if(Array.isArray(node))return node.map((item,index)=>React.createElement(React.Fragment,{key:index},web(item)));
 const p=node.props||{},children=web(node.children),common={style:p.style,testID:p.testID,pointerEvents:p.pointerEvents};
 if(node.type==='GestureDetector'||typeof node.type==='symbol')return React.createElement(React.Fragment,null,children);
 if(node.type==='Icon')return React.createElement(RN.Text,{style:{fontFamily:'Ionicons',fontSize:p.size,color:p.color,lineHeight:p.size+2}},String.fromCodePoint(glyphs[p.name]||glyphs['ellipse-outline']));
 if(node.type==='Image'||node.type==='CameraView'||node.type==='VideoView'){
  const fit=node.type==='CameraView'?'cover':p.contentFit||'contain';
  return React.createElement(RN.Image,{style:[p.style,{width:'100%',height:'100%'}],source:{uri:fixture,width:4032,height:3024},resizeMode:fit==='fill'?'stretch':fit});
 }
 if(node.type==='Text')return React.createElement(RN.Text,{...common,numberOfLines:p.numberOfLines,allowFontScaling:false},children);
 if(node.type==='LinearGradient'){
  const colors=(p.colors||[]).join(',');
  return React.createElement(RN.View,{...common,style:[p.style,{backgroundImage:`linear-gradient(to bottom,${colors})`}]},children);
 }
 if(node.type==='Pressable')return React.createElement(RN.View,{...common,accessibilityLabel:p.accessibilityLabel},children);
 if(node.type==='ScrollView')return React.createElement(RN.ScrollView,{...common,horizontal:p.horizontal,contentContainerStyle:p.contentContainerStyle,showsHorizontalScrollIndicator:false,showsVerticalScrollIndicator:false},children);
 if(node.type==='ActivityIndicator')return React.createElement(RN.ActivityIndicator,{color:p.color});
 if(node.type==='TextInput')return React.createElement(RN.Text,{style:p.style},p.value||p.placeholder||'');
 return React.createElement(RN.View,common,children);
}
function page(trees,{compare=true,title='Fotoğraf'}={}){
 const labels=['Kamera','Review','Editör'];
 const screens=trees.map((tree,index)=>{
  const markup=renderToStaticMarkup(React.createElement(RN.View,{style:{width:device.width,height:device.height,overflow:'hidden',backgroundColor:'#000'}},web(tree)));
  return compare?`<section><h2>${labels[index]}</h2><div class="phone"><div class="screen">${markup}</div></div></section>`:markup;
 }).join('');
 const css=RN.StyleSheet.getSheet().textContent;
 return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Story scene — ${title}</title><style>${css}
 @font-face{font-family:Ionicons;src:url(data:font/ttf;base64,${font})}*{box-sizing:border-box}body{margin:0;background:${compare?'#EAE6E2':'#000'};font-family:system-ui,sans-serif;color:#302D2A}${compare?`main{width:940px;margin:20px auto}h1{font-size:22px;margin:0 0 8px}p{font-size:12px;line-height:1.6;margin:0 0 12px}article{display:flex;gap:20px}section{width:294.75px}h2{font-size:14px;font-weight:600;margin:0 0 8px}.phone{width:294.75px;height:639px;overflow:hidden;background:#000}.screen{width:393px;height:852px;transform:scale(.75);transform-origin:0 0}.note{margin-top:14px;font-size:12px}footer{font-size:11px;line-height:1.6;margin-top:10px}`:''}</style>${compare?`<main><h1>${title} · Ortak 9:16 Story sahnesi</h1><p>393 × 852 · Safe Area 59 / 34 · Üç sahne: x=0, y=76,67, 393 × 698,67 · Referans: 1080 × 1920</p><article>${screens}</article><p class="note">Gerçek uygulama bileşenleri, React Native Web ile render edildi. Kamera ve video donanımı aynı 4032 × 3024 test karesiyle taklit edildi.</p><footer>Bu görüntüler fiziksel cihaz fotoğrafı veya native kamera doğrulaması değildir. Aynı kaynak kadrajı, sahne konumu ve araç yerleşimi karşılaştırılır.</footer></main>`:screens}</html>`;
}
async function readyImages(renderer){
 await renderer.settle();for(const image of renderer.views.filter(v=>v.type==='Image'&&v.props.onLoad))image.props.onLoad();await renderer.settle();renderer.render();await renderer.settle();
}
(async()=>{
 for(const video of [false,true]){
  const camera=createCameraRenderer(device),editor=createEditorRenderer({...device,video});
  try{
   await camera.settle();camera.ready();await camera.settle();camera.render();await camera.settle();
   let cameraTree=camera.tree;
   if(video){const shutter=camera.buttons.find(b=>b.delayLongPress);shutter.onTouchStart();shutter.onPressIn();shutter.onLongPress();await camera.settle();camera.ready();await camera.settle();camera.render();await camera.settle();cameraTree=camera.tree;camera.buttons.find(b=>b.delayLongPress).onPressOut();}
   else camera.tap();
   await readyImages(camera);await readyImages(editor);
   const trees=[cameraTree,camera.tree,editor.tree],kind=video?'video':'photo';
   fs.writeFileSync(path.join(root,`${kind}-comparison.html`),page(trees,{title:video?'Video karesi':'Fotoğraf'}));
   for(let i=0;i<3;i++)fs.writeFileSync(path.join(root,`${kind}-${['camera','review','editor'][i]}.html`),page([trees[i]],{compare:false}));
  }finally{camera.unmount();await camera.settle();editor.unmount();await editor.settle();}
 }
 console.log(root);
})().catch(error=>{console.error(error);process.exitCode=1;});

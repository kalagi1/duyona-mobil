const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const babel=require('@babel/core');
const React=require('react');
const RN=require('react-native-web');
const {renderToStaticMarkup}=require('react-dom/server');

function render(props={}) {
  const views=[],buttons=[],icons=[];
  const code=babel.transformSync(fs.readFileSync('app/components/AppHeader.jsx','utf8'),{filename:'AppHeader.jsx',babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code;
  const mocks={
    'react-native':{...RN,View:props=>{views.push(props);return React.createElement(RN.View,props);},Pressable:props=>{buttons.push(props);return React.createElement(RN.Pressable,props);}},
    '@expo/vector-icons':{Ionicons:props=>{icons.push(props);return null;}},
    'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:24,bottom:0,left:0,right:0})},
    '../src/theme/header':{HEADER_BUTTON_SIZE:36,HEADER_BUTTON_SHAPE:{width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center'}},
  };
  const mod={exports:{}};
  vm.runInThisContext('(function(require,module,exports){'+code+'\n})')(name=>mocks[name]||require(name),mod,mod.exports);
  const html=renderToStaticMarkup(React.createElement(mod.exports.default,{title:'En Çok Beğenilenler',showBack:true,...props}));
  return {views,buttons,icons,html};
}
test('reference header geometry wins over old screen styling',()=>{
 const r=render({onBackPress(){},bordered:true,backgroundColor:'#123456',contentStyle:{height:80,minHeight:80,paddingHorizontal:30},titleStyle:{fontSize:24}});
 const wrapper=RN.StyleSheet.flatten(r.views[0].style),content=RN.StyleSheet.flatten(r.views[1].style);
 assert.equal(wrapper.backgroundColor,'#FFFFFF');assert.equal(wrapper.borderBottomWidth,0);
 assert.equal(content.height,52);assert.equal(content.paddingHorizontal,12);
 assert.ok(r.html.includes('En Çok Beğenilenler'));
});
test('back control retains its handler and standard shape',()=>{
 let calls=0;const r=render({onBackPress:()=>calls++});const back=r.buttons.find(b=>b.accessibilityLabel==='Geri');
 back.onPress();assert.equal(calls,1);
 const style=RN.StyleSheet.flatten(back.style({pressed:false}));
 assert.equal(style.width,36);assert.equal(style.height,36);assert.equal(style.borderRadius,18);assert.equal(style.borderWidth,1);
 assert.equal(r.icons[0].name,'chevron-back');assert.equal(r.icons[0].size,20);
});
test('busy actions disable back without removing the title or action area',()=>{
 const r=render({onBackPress(){},backDisabled:true,rightContent:React.createElement(RN.Text,null,'Kaydet')});
 assert.equal(r.buttons[0].disabled,true);assert.ok(r.html.includes('Kaydet'));
});
test('profile keeps its custom header geometry and safe top remains separate',()=>{
 const r=render({variant:'profile',contentStyle:{minHeight:44,height:44},safeTop:true,onBackPress(){}});
 assert.equal(RN.StyleSheet.flatten(r.views[1].style).height,44);
 assert.equal(RN.StyleSheet.flatten(r.views[0].style).paddingTop,24);
 assert.equal(RN.StyleSheet.flatten(r.views[0].style).borderBottomWidth,1);
});
test('tab root header has a title without a fake back control',()=>{
 const r=render({title:'Grup Sohbetleri',showBack:false});assert.equal(r.buttons.length,0);assert.ok(r.html.includes('Grup Sohbetleri'));
});

test('transparent headers override white screen styling without changing safe-area or back geometry',()=>{
 for(const variant of ['standard','profile']) {
  let calls=0;
  const r=render({variant,transparent:true,safeTop:true,bordered:true,elevated:true,onBackPress:()=>calls++,style:{position:'absolute',top:0,backgroundColor:'#FFFFFF'}});
  const wrapper=RN.StyleSheet.flatten(r.views[0].style);
  assert.equal(wrapper.backgroundColor,'transparent');assert.equal(wrapper.borderBottomWidth,0);
  assert.equal(wrapper.shadowOpacity,0);assert.equal(wrapper.elevation,0);
  assert.equal(wrapper.paddingTop,24);assert.equal(wrapper.position,'absolute');
  r.buttons.find(b=>b.accessibilityLabel==='Geri').onPress();assert.equal(calls,1);
 }
});

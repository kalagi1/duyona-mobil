global.__DEV__=false;
const React=require('react'),RN=require('react-native-web');
const {createRenderer}=require('./feed-render.cjs');
const profile={id:1,name:'Deniz Yılmaz',username:'deniz',email:'deniz@example.com',role:'user',is_private_account:false};
function renderer(width=390,extra={}){return createRenderer(width,'Açık',{
 'react-native':{...RN,InputAccessoryView:RN.View,Platform:{OS:'ios',select:o=>o.ios??o.default},useWindowDimensions:()=>({width,height:844,scale:1,fontScale:1})},
 'react-native-safe-area-context':{SafeAreaView:RN.View,useSafeAreaInsets:()=>({top:0,bottom:20,left:0,right:0})},
 'expo-constants':{__esModule:true,default:{expoConfig:{version:'1.0.1'}}},
 'expo-status-bar':{StatusBar:()=>null,setStatusBarStyle(){}},
 '../src/lib/safeNavigation':{useFocusEffect(){},useIsFocused:()=>false},
 '../components/TurkishUppercaseText':{__esModule:true,default:RN.Text},
 '../components/PremiumSubscriptionScreen':{__esModule:true,default:()=>null},
 '../components/PremiumBadge':{isPremiumActive:()=>false},
 '../src/services/applePremiumService':{syncApplePremiumProfile:async()=>null},
 '../src/services/sessionGuard':{},
 '../src/services/authService':{logout:async()=>null},
 '../src/services/pushNotifications':{DEFAULT_NOTIFICATION_SETTINGS:{push:true,messages:true,social:true,rooms:true,roomReminders:true,psychology:false,marketing:false,webInfo:false,marketingFrequency:'off'},fetchNotificationSettings:async()=>({}),syncNotificationSettings:async()=>{}},
 '../src/services/queryOptions':{queryKeys:{profile:()=>['profile']}},
 '../src/lib/queryClient':{queryClient:{},clearAppQueryCache(){}},
 '../src/hooks/useAppQueries':{useProfileQuery:()=>({data:profile})},
 '../src/lib/apiClient':{__esModule:true,default:{}},
 '../components/AvatarWithFallback':{__esModule:true,default:props=>React.createElement(RN.View,{style:[props.style,{backgroundColor:'#F3F4F6',alignItems:'center',justifyContent:'center'}]},React.createElement(RN.Text,{style:{fontSize:20,color:'#475467'}},'D'))},
 '../components/AppModal':{__esModule:true,default:({visible,children})=>visible?children:null},
 '../../modules/stories/viewer/safety':{},
 '@tanstack/react-query':{useQuery:()=>({data:{replies_disabled:false},isPending:false}),useMutation:()=>({isPending:false,mutate(){}})},
 ...extra,
});}
module.exports={renderer};

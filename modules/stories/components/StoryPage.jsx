import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import AppHeader from '../../../app/components/AppHeader';
import { STORY } from '../theme';

export default function StoryPage({title,heading,description,children,refreshControl,rightIcon,onRightPress}) {
  return <View style={s.root}>
    <StatusBar style="dark" backgroundColor={STORY.paper}/>
    <Stack.Screen options={{headerShown:false}}/>
    <SafeAreaView edges={['top']} style={s.rootTop}>
      <AppHeader title={title} rightIcon={rightIcon} onRightPress={onRightPress} showBack backgroundColor={STORY.paper} onBackPress={()=>router.canGoBack()?router.back():router.replace('/')}/>
    </SafeAreaView>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content} refreshControl={refreshControl}>
      {heading&&<Text style={s.heading}>{heading}</Text>}
      {description&&<Text style={s.description}>{description}</Text>}
      {children}
    </ScrollView>
  </View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:STORY.paper},rootTop:{backgroundColor:STORY.paper},content:{padding:18,paddingBottom:48},heading:{fontSize:28,lineHeight:36,fontWeight:'500',color:STORY.ink,marginVertical:12},description:{fontSize:14,lineHeight:22,color:STORY.muted,marginBottom:24}});

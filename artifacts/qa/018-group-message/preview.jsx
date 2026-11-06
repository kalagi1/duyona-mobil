import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import GroupMessageRow from './components/GroupMessageRow';

const photo = Image.resolveAssetSource(require('../assets/images/icon.png'))?.uri;
const messages = [
 { id: '1', senderId: '2', senderName: 'Deniz Yılmaz', senderUsername: 'deniz1', senderAvatar: photo, text: 'Fotoğraflı katılımcının mesajı.' },
 { id: '2', senderId: '2', senderName: 'Deniz Yılmaz', senderUsername: 'deniz1', senderAvatar: photo, text: 'Aynı kişinin ardışık ikinci mesajı.', consecutive: true },
 { id: '3', senderId: '3', senderName: 'Deniz Yılmaz', senderUsername: 'deniz2', text: 'Aynı ad, farklı kullanıcı adı. Fotoğraf yok.' },
 { id: '4', senderId: '4', senderName: 'Çok Uzun Bir Adı ve Birden Fazla Soyadı Olan Test Katılımcısı', senderUsername: 'cok_uzun_benzersiz_bir_kullanici_adi_018_ikinci_bolum_son', text: 'Uzun ad ve kullanıcı adı tek satırda kısalmalı. Mesaj metni kullanılabilir genişlikte alt satıra geçmeli.' },
];
export default function GroupMessagePreview() {
 if (!__DEV__) return null;
 return <SafeAreaView style={styles.safe}>
   <Text style={styles.title}>018 · Yerel yerleşim kontrolü</Text>
   <Text style={styles.subtitle}>Test verileri · Sunucuya mesaj gönderilmez</Text>
   <ScrollView contentContainerStyle={styles.messages}>
    {messages.map(message => <GroupMessageRow key={message.id} enabled message={message} marginTop={message.consecutive ? 3 : 16}>
     <View style={styles.bubble}><Text style={styles.text}>{message.text}</Text></View>
     <Text style={styles.time}>13:56</Text>
    </GroupMessageRow>)}
   </ScrollView>
 </SafeAreaView>;
}
const styles = StyleSheet.create({
 safe: { flex: 1, backgroundColor: '#fff' },
 title: { fontSize: 18, fontWeight: '700', paddingHorizontal: 16, paddingTop: 12 },
 subtitle: { fontSize: 12, color: '#777', paddingHorizontal: 16, marginTop: 6 },
 messages: { paddingHorizontal: 16, paddingBottom: 30 },
 bubble: { borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#F7F4F2' },
 text: { fontSize: 14.5, color: '#1F2937', lineHeight: 20 },
 time: { fontSize: 11, color: '#9CA3AF', marginTop: 4, marginLeft: 4, marginBottom: 2 },
});

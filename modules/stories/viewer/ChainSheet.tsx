import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import apiClient from '../../../app/src/lib/apiClient';

type ChainPage = { prompt: string; can_join: boolean; next_cursor: number | null; participants: { story_id: number; user_id: number; name: string }[] };
export default function ChainSheet({ storyId, ownerId, onClose }: { storyId: number; ownerId: number; onClose: () => void }) {
  const query = useInfiniteQuery({
    queryKey: ['story-chain', ownerId, storyId],
    queryFn: async ({ pageParam, signal }) => (await apiClient.get<ChainPage>(`/stories/${storyId}/chain`, { signal, params: { cursor: pageParam } })).data,
    initialPageParam: 0,
    getNextPageParam: page => page.next_cursor ?? undefined,
    gcTime: 0,
  });
  const data = query.isFetching || query.isError ? undefined : query.data?.pages[0];
  const button = (label: string, onPress: () => void) => <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: 11 }}><Text style={{ color: '#efb19e', fontWeight: '600' }}>{label}</Text></Pressable>;
  return <Modal transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
      <Pressable accessibilityLabel="Zinciri kapat" style={{ flex: 1 }} onPress={onClose} />
      <View style={{ maxHeight: '70%', backgroundColor: '#191919', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36 }}>
        <Text style={{ color: 'white', fontSize: 18, fontWeight: '700' }}>Sen de Ekle</Text>
        {!!data && <Text style={{ color: 'white', paddingVertical: 8 }}>{data.prompt}</Text>}
        {data?.can_join && button('Galeriden hikâye ekle', () => {
          onClose(); router.push({ pathname: '/story/gallery', params: { chainStoryId: String(storyId) } });
        })}
        <ScrollView>
          {data && <Text style={{ color: '#aaa', marginTop: 8 }}>Görebildiğin katılımcılar</Text>}
          {data && query.data?.pages.flatMap(page => page.participants).map(person =>
            <View key={person.story_id}>{button(person.name, () => {
              onClose();
              router.push({ pathname: '/story/viewer', params: { userId: String(person.user_id), storyId: String(person.story_id), scope: 'profile' } });
            })}</View>)}
          {data && query.hasNextPage && button('Daha fazla', () => void query.fetchNextPage())}
          {query.isFetching && <ActivityIndicator color="#B55239" />}
          {query.isError && button('Zincir açılamadı · Tekrar dene', () => void query.refetch())}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

let requestSequence = 0;
export type MainTab = 'Grid' | 'Discover' | 'Compass' | 'Messages' | 'Profile';

// Main destinations always use the same shell, including links from full-screen flows.
export default function MainTabRedirect({ tab }: { tab: MainTab }) {
  const params = useLocalSearchParams();
  const [request] = useState(() => `${Date.now()}-${++requestSequence}`);
  return <Redirect href={{ pathname: '/', params: { ...params, main_tab: tab, main_tab_request: request } }} />;
}

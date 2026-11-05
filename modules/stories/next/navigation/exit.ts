export interface StoryExitRouter { canGoBack(): boolean; back(): void; replace(path: '/'): void }
export function createStoryExit(router: StoryExitRouter): () => void {
  let exited = false;
  return () => {
    if (exited) return;
    exited = true;
    if (router.canGoBack()) router.back(); else router.replace('/');
  };
}

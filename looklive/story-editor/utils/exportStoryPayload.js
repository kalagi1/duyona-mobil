export default function exportStoryPayload(state) {
  const media = state?.media
    ? {
        uri: state.media.uri,
        type: state.media.type || "image",
        width: state.media.width ?? null,
        height: state.media.height ?? null,
        duration: state.media.duration ?? null,
        filter: state.media.filterKey || "normal",
        scale: Number(state.media.scale || 1) || 1,
        translateX: Number(state.media.translateX || 0) || 0,
        translateY: Number(state.media.translateY || 0) || 0,
        rotation: Number(state.media.rotation || 0) || 0,
      }
    : null;

  const mall = state?.mall?.selectedMall
    ? {
        id: state.mall.selectedMall.id,
        name: state.mall.selectedMall.name,
        slug: state.mall.selectedMall.slug || undefined,
        city: state.mall.selectedMall.city || undefined,
        lat: state.mall.selectedMall.lat ?? undefined,
        lng: state.mall.selectedMall.lng ?? undefined,
        pinLabel: state.mall.selectedMall.pinLabel || undefined,
      }
    : null;

  const overlays = (Array.isArray(state?.overlays) ? state.overlays : []).map((overlay) => ({
    id: overlay?.id,
    type: overlay?.type,
    x: Number(overlay?.position?.x ?? overlay?.x ?? 0.5),
    y: Number(overlay?.position?.y ?? overlay?.y ?? 0.5),
    position: {
      x: Number(overlay?.position?.x ?? 0.5),
      y: Number(overlay?.position?.y ?? 0.5),
    },
    scale: Number(overlay?.scale || 1) || 1,
    rotation: Number(overlay?.rotation || 0) || 0,
    zIndex: Number(overlay?.zIndex || 0) || 0,
    width: Number(overlay?.width || 0) || undefined,
    height: Number(overlay?.height || 0) || undefined,
    mall: overlay?.mall || undefined,
    location: overlay?.location || overlay?.meta?.location || undefined,
    style: overlay?.style || overlay?.meta?.style || undefined,
    text: overlay?.text || overlay?.meta?.text || undefined,
    link: overlay?.link || overlay?.meta?.link || undefined,
    paths: overlay?.paths || overlay?.meta?.paths || undefined,
    eraserPaths: overlay?.eraserPaths || overlay?.meta?.eraserPaths || undefined,
    backgroundColor: overlay?.backgroundColor || overlay?.meta?.backgroundColor || undefined,
  }));

  const editorMode = state?.editorMode === "grid" ? "grid" : "single";
  const templateId = state?.gridTemplateId || null;
  const mediaItems = (Array.isArray(state?.gridMediaItems) ? state.gridMediaItems : []).map(
    (item, index) => ({
      id: item?.id,
      uri: item?.uri,
      type: item?.type || "image",
      width: item?.width ?? null,
      height: item?.height ?? null,
      duration: item?.duration ?? null,
      slotIndex: Number(item?.slotIndex ?? index) || 0,
      scale: Number(item?.scale || 1) || 1,
      translateX: Number(item?.translateX || 0) || 0,
      translateY: Number(item?.translateY || 0) || 0,
      rotation: Number(item?.rotation || 0) || 0,
    })
  );

  return {
    editorMode,
    templateId,
    media,
    mediaItems,
    mall,
    overlays,
  };
}

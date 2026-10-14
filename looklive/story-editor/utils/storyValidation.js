const isNormalizedPointValid = (point) => {
  const x = Number(point?.x);
  const y = Number(point?.y);
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0.04 && x <= 0.96 && y >= 0.04 && y <= 0.96;
};

export function getStoryValidation(state) {
  const media = state?.media || null;
  const selectedMall = state?.mall?.selectedMall || null;
  const overlays = Array.isArray(state?.overlays) ? state.overlays : [];
  const mallPinOverlay = overlays.find((overlay) => overlay?.type === "mall-pin") || null;
  const hasSourceShareOverlay = overlays.some(
    (overlay) => overlay?.type === "source-post" || overlay?.type === "source-story"
  );
  const isSharedCard = String(media?.presentationMode || "").toLowerCase() === "shared-card";
  const isShareStory = isSharedCard || hasSourceShareOverlay;

  if (!media?.uri) {
    return { isValid: false, code: "missing-media", message: "Story paylaşmak için önce bir görsel veya video seçmelisin." };
  }

  if (isShareStory) {
    return {
      isValid: true,
      code: "ok",
      message: "",
      mallPinOverlay: null,
    };
  }

  if (!selectedMall?.id) {
    return { isValid: false, code: "missing-mall", message: "Story paylaşmak için bir AVM seçmelisin." };
  }

  if (!mallPinOverlay) {
    return { isValid: false, code: "missing-mall-pin", message: "Story paylaşmak için AVM pinini görsel üzerine yerleştirmelisin." };
  }

  if (String(mallPinOverlay?.mall?.id || "") !== String(selectedMall.id)) {
    return { isValid: false, code: "mismatched-mall-pin", message: "AVM pini seçtiğin AVM ile eşleşmiyor. Lütfen pini yeniden yerleştir." };
  }

  if (!isNormalizedPointValid(mallPinOverlay?.position)) {
    return { isValid: false, code: "invalid-mall-pin-position", message: "AVM pini gecerli bir konumda degil. Lutfen pini gorsel icinde yeniden konumlandir." };
  }

  return {
    isValid: true,
    code: "ok",
    message: "",
    mallPinOverlay,
  };
}

export default getStoryValidation;

import { showMessage } from "react-native-flash-message";
import { captureRef } from "react-native-view-shot";

import { navigateFullScreen } from "../../../navigation/rootNavigation";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const scaleNormalizedFrame = (frame, scale = 1) => {
  const width = Number(frame?.width);
  const height = Number(frame?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return frame;
  return {
    ...(frame || {}),
    width: width * scale,
    height: height * scale,
  };
};

export default async function openViewShotShareToStory({
  viewShotRef,
  source = "look-share-card",
  width,
  height,
  format = "png",
  routeParams,
}) {
  const target = viewShotRef?.current || null;
  const capture = typeof target?.capture === "function" ? target.capture.bind(target) : null;
  if (!capture && !target) {
    showMessage({
      message: "Paylaşım hazırlanamadı",
      description: "İçerik şu an story olarak hazırlanamadı.",
      type: "warning",
      duration: 1800,
    });
    return false;
  }

  const sharedPostType = String(
    routeParams?.shareMeta?.post_type || routeParams?.shareMeta?.postType || ""
  ).toLowerCase();
  const initialScale =
    sharedPostType === "lookplay"
      ? 0.86
      : routeParams?.shareMeta
      ? 0.78
      : 1;
  const nextRouteParams =
    routeParams?.shareMeta
      ? {
          ...(routeParams || {}),
          shareMeta: {
            ...routeParams.shareMeta,
            frame: scaleNormalizedFrame(
              routeParams.shareMeta.frame || routeParams.shareMeta.targetFrame,
              initialScale
            ),
          },
        }
      : routeParams;

  try {
    await wait(40);
    const options = {
      format,
      quality: format === "png" ? 1 : 0.95,
      result: "tmpfile",
    };
    const uri = capture ? await capture(options) : await captureRef(target, options);

    if (!uri) {
      throw new Error("missing-share-uri");
    }

    navigateFullScreen("StoryEditorScreen", {
      ...(nextRouteParams || {}),
      initialMedia: {
        uri,
        type: "photo",
        width: Number(width) || undefined,
        height: Number(height) || undefined,
        scale: initialScale,
        presentationMode: routeParams?.shareMeta ? "shared-card" : undefined,
        source,
      },
    });
    return true;
  } catch {
    showMessage({
      message: "Paylaşım hazırlanamadı",
      description: "LookLive paylaşımı şu an oluşturulamadı. Tekrar deneyebilirsin.",
      type: "warning",
      duration: 1800,
    });
    return false;
  }
}

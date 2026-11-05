import React, { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "../../../app/src/lib/feedback/store";
import Modal from "../../../app/components/AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ViewShot from "react-native-view-shot";
import { useTranslation } from "react-i18next";

import FullScreenContainer from "../../../../components/layout/FullScreenContainer";
import { APP_FULLSCREEN_STATUS_BG } from "../../../../system/statusBar";
import client from "../../../../api/client";
import {
  SCREEN_APPEARANCE,
  useScreenAppearance,
} from "../../../../system/screenAppearance";
import LookLiveCanvas from "../../components/LookLiveCanvas";
import StoryCanvas from "../components/StoryCanvas";
import StoryTopbar from "../components/StoryTopbar";
import StoryBottomActions from "../components/StoryBottomActions";
import StoryInlineEditorModal from "../components/StoryInlineEditorModal";
import StoryDrawColorPickerModal from "../components/StoryDrawColorPickerModal";
import MallPickerSheet from "../components/MallPickerSheet";
import StoryRightToolbar from "../components/StoryRightToolbar";
import StoryShareBar from "../components/StoryShareBar";
import GridTemplatePicker from "../components/GridTemplatePicker";
import DeleteDropZone from "../components/DeleteDropZone";
import useStoryEditor from "../hooks/useStoryEditor";
import useStoryUploadSync from "../../../../components/stories/hooks/useStoryUploadSync";
import TextEditorModal from "../../../../screens/Story/TextEditorModal";
import { STORY_FILTER_PRESETS } from "../../../../components/stories/storyFilters";
import { showMessage } from "react-native-flash-message";
import { captureRefToGallery } from "../../../../utils/saveMediaToGallery";
import { triggerLightFilterHaptic } from "../../../../utils/haptics";

const waitForNextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

export default function StoryEditorScreen({ navigation, route }) {
  useScreenAppearance(SCREEN_APPEARANCE.FORCED_DARK_MEDIA);
  const { t } = useTranslation("common");
  const insets = useSafeAreaInsets();
  const incomingInitialMedia = route?.params?.initialMedia || null;
  const initialMediaList = route?.params?.initialMediaList || [];
  const republishSource = route?.params?.republishSource || null;
  const republishMeta = route?.params?.republishMeta || null;
  const shareMeta = route?.params?.shareMeta || null;
  const canvasRef = useRef(null);
  const sourceCaptureRef = useRef(null);
  const republishFetchKeyRef = useRef(null);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [initialMedia, setInitialMedia] = useState(incomingInitialMedia);
  const [republishSourceStory, setRepublishSourceStory] = useState(null);
  const [sourceMediaReady, setSourceMediaReady] = useState(false);
  const [preparingRepublishMedia, setPreparingRepublishMedia] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [keyboardScreenY, setKeyboardScreenY] = useState(0);
  const [dragState, setDragState] = useState({
    dragging: false,
    overlayId: null,
    nearDelete: false,
    centerX: null,
    centerY: null,
    alignedX: false,
    alignedY: false,
  });
  const [drawColor, setDrawColor] = useState("#FFFFFF");
  const [drawColorPickerVisible, setDrawColorPickerVisible] = useState(false);
  const [drawWidth] = useState(6);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [saveToastVisible, setSaveToastVisible] = useState(false);
  const {
    addOptimisticStory,
    removePendingStory,
    fetchStories,
    cacheStoryRenderPayload,
    commitUploadedStory,
  } = useStoryUploadSync();
  const {
    ui,
    media,
    editorMode,
    gridMediaItems,
    gridTemplateId,
    gridTemplates,
    overlays,
    selectedOverlayId,
    selectedOverlay,
    defaultTextPayload,
    selectedMall,
    mallPinOverlay,
    drawingOverlay,
    mallList,
    mallQuery,
    mallLoading,
    canvasSize,
    setCanvasSize,
    pickMedia,
    openMallPicker,
    setMallQuery,
    selectMall,
    cycleMallPinVariant,
    openDrawEditor,
    openTextEditor,
    saveTextOverlay,
    openLinkEditor,
    saveLinkOverlay,
    selectOverlay,
    deselectOverlay,
    updateOverlay,
    updateMediaTransform,
    updateGridItem,
    swapGridItems,
    selectGridTemplate,
    setFilter,
    setMode,
    commitDrawStroke,
    undoLastDrawStroke,
    clearDrawing,
    fillDrawingBackground,
    removeOverlayById,
    validation,
    canPublish,
    payload,
  } = useStoryEditor({ initialMedia, initialMediaList });
  const sharedLookOverlay = useMemo(() => {
    const postId = Number(
      shareMeta?.post_id ||
        shareMeta?.postId ||
        shareMeta?.target_id ||
        shareMeta?.targetId ||
        0
    ) || null;
    if (!postId) return null;

    const frame = shareMeta?.frame || shareMeta?.targetFrame || null;
    const x = Number(frame?.x ?? 0.5) || 0.5;
    const y = Number(frame?.y ?? 0.43) || 0.43;
    const width = Number(frame?.width ?? 0.88) || 0.88;
    const height = Number(frame?.height ?? 0.74) || 0.74;

    return {
      id: `source-post-${postId}`,
      type: "source-post",
      x,
      y,
      position: { x, y },
      width,
      height,
      scale: 1,
      rotation: 0,
      zIndex: 999,
      post_id: postId,
      post_type: String(shareMeta?.post_type || shareMeta?.postType || "lookshot"),
      target_id: postId,
      targetId: postId,
      label: "Look'a Git",
    };
  }, [shareMeta]);

  const hiddenCaptureWidth = screenWidth;
  const hiddenCaptureHeight = Math.max(
    1,
    screenHeight - Math.max(insets.top || 0, 0) - Math.max(insets.bottom || 0, 0) - 112
  );

  React.useEffect(() => {
    setInitialMedia(incomingInitialMedia || null);
  }, [incomingInitialMedia]);

  React.useEffect(() => {
    const sourceStoryId = Number(republishMeta?.source_story_id || 0);
    const sourceUserId = Number(republishMeta?.source_user_id || 0);
    const isNotificationRepublish =
      incomingInitialMedia?.source === "story-mention-notification";

    if (!isNotificationRepublish || sourceStoryId <= 0 || sourceUserId <= 0) {
      return;
    }

    const fetchKey = `${sourceUserId}:${sourceStoryId}`;
    if (republishFetchKeyRef.current === fetchKey) {
      return;
    }
    republishFetchKeyRef.current = fetchKey;

    let cancelled = false;
    setPreparingRepublishMedia(true);
    setRepublishSourceStory(null);
    setSourceMediaReady(false);

    (async () => {
      try {
        const response = await client.get(`/user/${sourceUserId}/stories`);
        const groups = Array.isArray(response?.data) ? response.data : [];
        const stories = groups.flatMap((entry) =>
          Array.isArray(entry?.stories) ? entry.stories : []
        );
        const matched = stories.find(
          (entry) => Number(entry?.id || 0) === sourceStoryId
        );

        if (cancelled) return;

        if (matched) {
          setRepublishSourceStory(matched);
          return;
        }

        setPreparingRepublishMedia(false);
      } catch {
        if (!cancelled) {
          setPreparingRepublishMedia(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [incomingInitialMedia?.source, republishMeta?.source_story_id, republishMeta?.source_user_id]);

  React.useEffect(() => {
    if (!republishSourceStory || !sourceMediaReady || !sourceCaptureRef.current) {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        await new Promise((resolve) => setTimeout(resolve, 60));
        const capturedUri = await sourceCaptureRef.current?.capture?.({
          format: "png",
          quality: 1,
          result: "tmpfile",
        });
        if (!capturedUri || cancelled) return;
        setInitialMedia({
          uri: capturedUri,
          type: "photo",
          width: hiddenCaptureWidth,
          height: hiddenCaptureHeight,
          source: "story-mention-captured",
        });
      } finally {
        if (!cancelled) {
          setPreparingRepublishMedia(false);
          setRepublishSourceStory(null);
          setSourceMediaReady(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hiddenCaptureHeight, hiddenCaptureWidth, republishSourceStory, sourceMediaReady]);

  const forceClose = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.getParent?.()?.goBack?.();
  };

  const handleBack = () => {
    if (ui?.isDirty) {
      setExitConfirmVisible(true);
      return;
    }
    forceClose();
  };

  const handleCanvasPress = () => {
    if (dragState?.dragging) return;
    if (ui?.mode && ui.mode !== "idle") return;
    if (selectedOverlayId) {
      deselectOverlay();
      return;
    }
    openTextEditor();
  };

  React.useEffect(() => {
    const handleFrame = (event) => {
      const nextY = Number(event?.endCoordinates?.screenY || 0);
      setKeyboardScreenY(nextY > 0 ? nextY : 0);
    };
    const handleHide = () => setKeyboardScreenY(0);
    const subs = [
      Keyboard.addListener("keyboardWillChangeFrame", handleFrame),
      Keyboard.addListener("keyboardDidChangeFrame", handleFrame),
      Keyboard.addListener("keyboardWillHide", handleHide),
      Keyboard.addListener("keyboardDidHide", handleHide),
    ];
    return () => {
      subs.forEach((sub) => sub?.remove?.());
    };
  }, []);

  const buildLegacyLocationSticker = () => {
    if (!mallPinOverlay?.mall?.id) return null;
    return {
      id: mallPinOverlay.mall.id,
      target_type: "mall",
      target_id: mallPinOverlay.mall.id,
      name: mallPinOverlay.mall.name,
      title: mallPinOverlay.mall.name,
      city: mallPinOverlay.mall.city || null,
      lat: mallPinOverlay.mall.lat ?? null,
      lng: mallPinOverlay.mall.lng ?? null,
      x: Number(mallPinOverlay?.position?.x ?? 0.5),
      y: Number(mallPinOverlay?.position?.y ?? 0.26),
      position: mallPinOverlay.position,
      scale: mallPinOverlay.scale,
      rotation: mallPinOverlay.rotation,
      variant: mallPinOverlay?.style?.variant || "badge",
      style: {
        variant: mallPinOverlay?.style?.variant || "badge",
        anchor: "center",
        coordinateSpace: "image_rect",
      },
      type: "mall-pin",
      mall: mallPinOverlay.mall,
    };
  };

  const handleSaveToGallery = async () => {
    if (isSavingImage) return;
    setIsSavingImage(true);
    try {
      const fallbackUri =
        typeof payload?.media?.uri === "string" && payload.media.uri.length
          ? payload.media.uri
          : null;
      const saved = await captureRefToGallery({
        captureRef: canvasRef,
        fallbackUri,
        deniedMessage:
          t("story.viewer.savePermissionDescription"),
        successMessage: t("looklive.create.saveSuccessTitle"),
        successDescription: t("story.viewer.saveSuccessDescription"),
        errorMessage: t("looklive.create.saveFailedTitle"),
        errorDescription: t("story.editor.imagePrepareFailed"),
        beforeCapture: async () => {
          deselectOverlay();
          setMode("idle");
          await waitForNextFrame();
        },
      });
      if (!saved) return;
      setSaveToastVisible(true);
      setTimeout(() => {
        setSaveToastVisible(false);
      }, 1800);
    } catch {
      showMessage({
        message: t("looklive.create.saveFailedTitle"),
        description: t("story.editor.gallerySaveFailedDescription"),
        type: "warning",
        duration: 2200,
      });
    } finally {
      setIsSavingImage(false);
    }
  };

  const handlePublish = async () => {
    if (!canPublish) {
      Alert.alert(t("story.editor.notReadyTitle"), validation?.message || t("story.editor.notReadyDescription"));
      return;
    }
    if (!payload?.media?.uri || isPublishing) return;

    const locationSticker = buildLegacyLocationSticker();
    const firstTextOverlay = payload.overlays.find((overlay) => overlay?.type === "text") || null;
    const firstLinkOverlay = payload.overlays.find((overlay) => overlay?.type === "link") || null;
    const firstLinkSticker = firstLinkOverlay
      ? {
          ...firstLinkOverlay,
          url: firstLinkOverlay?.url || firstLinkOverlay?.link?.url || null,
          label:
            firstLinkOverlay?.label ||
            firstLinkOverlay?.title ||
            firstLinkOverlay?.link?.title ||
            null,
          x:
            Number(firstLinkOverlay?.x ?? firstLinkOverlay?.position?.x ?? 0.5) ||
            0.5,
          y:
            Number(firstLinkOverlay?.y ?? firstLinkOverlay?.position?.y ?? 0.2) ||
            0.2,
        }
      : null;
    const drawingBackgroundColor =
      (Array.isArray(payload?.overlays)
        ? payload.overlays.find((overlay) => overlay?.type === "drawing")?.backgroundColor
        : null) || null;
    const hasCustomMediaTransform =
      Math.abs(Number(payload?.media?.scale || 1) - 1) > 0.001 ||
      Math.abs(Number(payload?.media?.rotation || 0)) > 0.001;
    let publishingMediaUri = payload.media.uri;
    let storyType = payload.media.type === "video" ? "video" : "photo";
    const shouldCaptureCanvas =
      storyType !== "video" ||
      payload?.editorMode === "grid" ||
      !!republishSource?.storyId ||
      hasCustomMediaTransform ||
      !!drawingBackgroundColor;
    const isFlattenedPublish = shouldCaptureCanvas;
    if (shouldCaptureCanvas) {
      const capturedUri = await canvasRef.current?.capture?.();
      if (!capturedUri) {
        showMessage({
          message: t("story.viewer.prepareFailedTitle"),
          description: t("story.editor.exportFailedDescription"),
          type: "warning",
          duration: 2200,
        });
        return;
      }
      publishingMediaUri = capturedUri;
      storyType = "photo";
    }
    const mediaAsset = {
      uri: publishingMediaUri,
      type: storyType,
      width: canvasSize?.width || payload.media.width,
      height: canvasSize?.height || payload.media.height,
      scale: isFlattenedPublish ? 1 : payload.media.scale,
      rotation: isFlattenedPublish ? 0 : payload.media.rotation,
    };
    const persistedLocationSticker = locationSticker
      ? (
          isFlattenedPublish
            ? {
                ...locationSticker,
                style: {
                  ...(locationSticker?.style || {}),
                  interaction_only: true,
                },
              }
            : locationSticker
        )
      : null;
    const persistedTextSticker = firstTextOverlay
      ? (
          isFlattenedPublish
            ? {
                ...firstTextOverlay,
                interaction_only: true,
                style: {
                  ...(firstTextOverlay?.style || {}),
                  interaction_only: true,
                },
              }
            : firstTextOverlay
        )
      : null;
    const persistedLinkSticker = firstLinkSticker
      ? (
          isFlattenedPublish
            ? {
                ...firstLinkSticker,
                interaction_only: true,
                style: {
                  ...(firstLinkSticker?.style || {}),
                  interaction_only: true,
                },
              }
            : firstLinkSticker
        )
      : null;
    const baseOverlays = Array.isArray(payload?.overlays) ? payload.overlays : [];
    const metadataOverlays = sharedLookOverlay
      ? [...baseOverlays.filter((overlay) => overlay?.id !== sharedLookOverlay.id), sharedLookOverlay]
      : baseOverlays;
    const persistedOverlays = isFlattenedPublish
      ? metadataOverlays.map((overlay) => ({
          ...overlay,
          interaction_only: true,
          style: {
            ...(overlay?.style || {}),
            interaction_only: true,
          },
        }))
      : metadataOverlays;
    const persistedFitMode = isFlattenedPublish ? "contain" : "cover";
    const persistedMediaScale = isFlattenedPublish ? 1 : payload.media.scale || 1;
    const persistedMediaRotation = isFlattenedPublish ? 0 : payload.media.rotation || 0;

    setIsPublishing(true);
    const optimisticId = await addOptimisticStory?.({
      media: mediaAsset,
      type: storyType,
      locationSticker: persistedLocationSticker,
      textSticker: persistedTextSticker,
      linkSticker: persistedLinkSticker,
      overlays: persistedOverlays,
      filterKey: payload.media.filter || "normal",
      fitMode: persistedFitMode,
      mediaScale: persistedMediaScale,
      mediaRotation: persistedMediaRotation,
      sourceStory: republishMeta || null,
    });

    requestAnimationFrame(() => {
      navigation.goBack();
    });

    if (!optimisticId) {
      setIsPublishing(false);
      return;
    }

    (async () => {
    try {
      const fd = new FormData();
      fd.append("type", storyType);
      fd.append("caption", "");
      fd.append("editor_mode", String(payload?.editorMode || "single"));
      fd.append("filter_key", String(payload.media.filter || "normal"));
      fd.append("fit_mode", persistedFitMode);
      fd.append("media_scale", String(Number(persistedMediaScale || 1) || 1));
      fd.append("media_rotation", String(Number(persistedMediaRotation || 0) || 0));
      if (payload?.templateId) {
        fd.append("template_id", String(payload.templateId));
      }
      if (Array.isArray(payload?.mediaItems) && payload.mediaItems.length) {
        fd.append("media_items", JSON.stringify(payload.mediaItems));
      }
      fd.append("media[]", {
        uri: publishingMediaUri,
        type: storyType === "video" ? "video/mp4" : "image/jpeg",
        name: storyType === "video" ? "story.mp4" : "story-grid.jpg",
      });
      if (selectedMall?.id) {
        fd.append("mall_id", String(selectedMall.id));
        fd.append("mall_name", String(selectedMall.name || ""));
        fd.append("mall", JSON.stringify(payload.mall));
      }
      fd.append("audience", "story");
      if (persistedLocationSticker) {
        fd.append("location_sticker", JSON.stringify(persistedLocationSticker));
      }
      if (persistedTextSticker) {
        fd.append("text_sticker", JSON.stringify(persistedTextSticker));
      }
      if (persistedLinkSticker) {
        fd.append("link_sticker", JSON.stringify(persistedLinkSticker));
        if (persistedLinkSticker?.url) {
          fd.append("link_url", String(persistedLinkSticker.url));
        }
      }
      if (republishMeta?.source_story_id) {
        fd.append("source_story_id", String(Number(republishMeta.source_story_id)));
      }
      if (republishMeta?.source_user_id) {
        fd.append("source_user_id", String(Number(republishMeta.source_user_id)));
      }
      if (republishMeta?.source_business_id) {
        fd.append("source_business_id", String(Number(republishMeta.source_business_id)));
      }
      if (republishMeta?.source_story_style) {
        fd.append("source_story_style", String(republishMeta.source_story_style));
      }
      fd.append("overlays", JSON.stringify(persistedOverlays));

      const createRes = await client.post("/stories", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const createdStory =
        createRes?.data?.data || createRes?.data?.story || createRes?.data || null;
      const createdMediaUrl =
        createdStory?.media_url ||
        (Array.isArray(createdStory?.media_urls) ? createdStory.media_urls[0] : null) ||
        publishingMediaUri ||
        null;
      cacheStoryRenderPayload?.(
        createdStory,
        {
          media: createdMediaUrl
            ? {
                uri: createdMediaUrl,
                type: storyType,
              }
            : mediaAsset,
          locationSticker: persistedLocationSticker,
          textSticker: persistedTextSticker,
          linkSticker: persistedLinkSticker,
          overlays: persistedOverlays,
          filterKey: payload.media.filter || "normal",
          fitMode: persistedFitMode,
          mediaScale: persistedMediaScale,
          mediaRotation: persistedMediaRotation,
          sourceStory: republishMeta || null,
        }
      );
      commitUploadedStory?.({
        createdStory,
        pendingId: optimisticId,
        payload: {
          media: createdMediaUrl
            ? {
                uri: createdMediaUrl,
                type: storyType,
              }
            : mediaAsset,
          locationSticker: persistedLocationSticker,
          textSticker: persistedTextSticker,
          linkSticker: persistedLinkSticker,
          overlays: persistedOverlays,
          filterKey: payload.media.filter || "normal",
          fitMode: persistedFitMode,
          mediaScale: persistedMediaScale,
          mediaRotation: persistedMediaRotation,
          sourceStory: republishMeta || null,
        },
      });

      removePendingStory?.(optimisticId);
      await fetchStories?.({ force: true, ttlMs: 0 });
    } catch (error) {
      if (!error?.response) {
        showMessage({
          message: t("story.editor.uploadingTitle"),
          description: t("story.editor.uploadingDescription"),
          type: "info",
          duration: 2200,
        });
        return;
      }
      removePendingStory?.(optimisticId);
      showMessage({
        message: t("story.editor.uploadFailedTitle"),
        description: t("story.editor.uploadFailedDescription"),
        type: "warning",
        duration: 2200,
      });
    }
    })();
  };

  const applyAdjacentFilter = (direction) => {
    const currentKey = payload?.media?.filter || "normal";
    const currentIndex = STORY_FILTER_PRESETS.findIndex((item) => item.key === currentKey);
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex =
      direction === "next"
        ? (safeIndex + 1) % STORY_FILTER_PRESETS.length
        : (safeIndex - 1 + STORY_FILTER_PRESETS.length) % STORY_FILTER_PRESETS.length;
    triggerLightFilterHaptic();
    setFilter(STORY_FILTER_PRESETS[nextIndex]?.key || "normal");
  };

  return (
    <FullScreenContainer
      backgroundColor={APP_FULLSCREEN_STATUS_BG}
      topBackgroundColor={APP_FULLSCREEN_STATUS_BG}
      bottomBackgroundColor={APP_FULLSCREEN_STATUS_BG}
      includeTopSafeArea={false}
      includeBottomSafeArea={false}
      contentInsetTop={insets.top}
      barStyle="light-content"
      safeAreaStyle={styles.safeArea}
      contentStyle={styles.screen}
    >
      {preparingRepublishMedia ? (
        <View style={styles.preparingOverlay}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.preparingText}>{t("story.editor.preparingLooklive")}</Text>
        </View>
      ) : null}

      <View style={styles.editorArea}>
        <StoryCanvas
          ref={canvasRef}
          media={media}
          editorMode={editorMode}
          gridMediaItems={gridMediaItems}
          gridTemplateId={gridTemplateId}
          overlays={overlays}
          selectedOverlayId={selectedOverlayId}
          hiddenOverlayId={ui?.mode === "text-edit" && selectedOverlay?.type === "text" ? selectedOverlay.id : null}
          canvasSize={canvasSize}
          onCanvasLayout={(event) => {
            const { width, height } = event.nativeEvent.layout || {};
            if (!width || !height) return;
            setCanvasSize((prev) =>
              prev.width === width && prev.height === height ? prev : { width, height }
            );
          }}
          onPickMedia={pickMedia}
          onUpdateMediaTransform={updateMediaTransform}
          onUpdateGridItem={updateGridItem}
          onSwapGridItems={swapGridItems}
          onSelectOverlay={selectOverlay}
          onUpdateOverlay={updateOverlay}
          onDeleteOverlay={removeOverlayById}
          onDragStateChange={setDragState}
          onEditText={(overlayId) => {
            selectOverlay(overlayId);
            openTextEditor();
          }}
          onEditLink={(overlayId) => {
            selectOverlay(overlayId);
            openLinkEditor();
          }}
          onTapMallPin={() => {
            cycleMallPinVariant();
          }}
          drawEnabled={ui?.mode === "drawing"}
          drawPaths={drawingOverlay?.paths || []}
          eraserPaths={drawingOverlay?.eraserPaths || []}
          drawBackgroundColor={drawingOverlay?.backgroundColor || null}
          drawColor={drawColor}
          drawWidth={drawWidth}
          isEraser={false}
          onCommitDrawStroke={commitDrawStroke}
          onCanvasLongPress={() => fillDrawingBackground(drawColor)}
          onSingleTapCanvas={handleCanvasPress}
          onSwipePrevFilter={() => applyAdjacentFilter("prev")}
          onSwipeNextFilter={() => applyAdjacentFilter("next")}
        />

        <StoryTopbar
          onBack={handleBack}
          uiMode={ui?.mode || "idle"}
          onUndoDraw={undoLastDrawStroke}
          onClearDraw={clearDrawing}
          onDoneDraw={() => setMode("idle")}
        />

        {ui?.mode !== "drawing" ? (
          <StoryRightToolbar
            mediaReady={!!media?.uri}
            uiMode={ui?.mode || "idle"}
            showLayout={editorMode === "grid"}
            onOpenText={openTextEditor}
            onOpenMallPicker={openMallPicker}
            onOpenLink={openLinkEditor}
            onOpenLayout={() => setMode(ui?.mode === "layout" ? "idle" : "layout")}
            onOpenDraw={openDrawEditor}
            onSave={handleSaveToGallery}
            isSaving={isSavingImage}
          />
        ) : null}

        {dragState.dragging && dragState.alignedX ? <View pointerEvents="none" style={styles.verticalGuide} /> : null}
        {dragState.dragging && dragState.alignedY ? <View pointerEvents="none" style={styles.horizontalGuide} /> : null}
        {saveToastVisible ? (
          <View pointerEvents="none" style={styles.saveToast}>
            <Text style={styles.saveToastText}>Galeriye kaydedildi</Text>
          </View>
        ) : null}

      </View>

      <StoryShareBar
        canPublish={canPublish}
        isPublishing={isPublishing}
        onSubmit={handlePublish}
        bottomInset={insets.bottom}
        hidePrimary={ui?.mode === "drawing"}
        leftAccessory={
          ui?.mode === "drawing" ? (
            <StoryBottomActions
              inline
              uiMode="drawing"
              drawColor={drawColor}
              onSelectDrawColor={setDrawColor}
              onOpenDrawColorPicker={() => setDrawColorPickerVisible(true)}
            />
          ) : editorMode === "grid" && gridTemplates?.length ? (
            <GridTemplatePicker
              templates={gridTemplates}
              activeTemplateId={gridTemplateId}
              onSelectTemplate={selectGridTemplate}
            />
          ) : null
        }
      />

      <DeleteDropZone
        visible={dragState.dragging}
        active={dragState.nearDelete}
        bottomInset={insets.bottom}
      />

      <TextEditorModal
        visible={ui?.mode === "text-edit"}
        initialValue={
          selectedOverlay?.type === "text"
            ? { ...defaultTextPayload, ...(selectedOverlay?.payload || {}), text: selectedOverlay.text || "" }
            : defaultTextPayload
        }
        keyboardScreenY={keyboardScreenY}
        onLocation={() => {
          setMode("idle");
          openMallPicker();
        }}
        onCancel={() => setMode("idle")}
        onCommit={(payloadDraft) => {
          saveTextOverlay(payloadDraft);
          setMode("idle");
        }}
      />

      <StoryDrawColorPickerModal
        visible={drawColorPickerVisible}
        color={drawColor}
        mediaUri={media?.uri}
        mediaType={media?.type}
        onClose={() => setDrawColorPickerVisible(false)}
        onSelectColor={(nextColor) => {
          setDrawColor(nextColor);
        }}
      />

      <StoryInlineEditorModal
        visible={ui?.mode === "link-edit"}
        title={t("story.editor.addLink")}
        fields={[
          { key: "url", label: "URL", placeholder: "https://..." },
          { key: "title", label: t("story.editor.titleLabel"), placeholder: t("story.editor.titlePlaceholder") },
        ]}
        initialValues={{
          url: selectedOverlay?.type === "link" ? selectedOverlay.link?.url || "" : "",
          title: selectedOverlay?.type === "link" ? selectedOverlay.link?.title || "" : "",
        }}
        onClose={() => setMode("idle")}
        onSave={(draft) => {
          if (saveLinkOverlay(draft)) {
            setMode("idle");
          }
        }}
      />

      <MallPickerSheet
        visible={ui?.mode === "mall-picker"}
        malls={mallList}
        loading={mallLoading}
        selectedMallId={selectedMall?.id}
        query={mallQuery}
        onChangeQuery={setMallQuery}
        onClose={() => setMode("idle")}
        onSelectMall={selectMall}
      />

      <Modal
        visible={exitConfirmVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setExitConfirmVisible(false)}
      >
        <Pressable
          style={styles.exitModalBackdrop}
          onPress={() => setExitConfirmVisible(false)}
        >
          <Pressable style={styles.exitModalCard} onPress={() => {}}>
            <Text style={styles.exitModalTitle}>{t("story.editor.discardTitle")}</Text>
            <Text style={styles.exitModalText}>
              {t("story.editor.discardDescription")}
            </Text>
            <View style={styles.exitModalActions}>
              <Pressable
                onPress={() => setExitConfirmVisible(false)}
                style={[styles.exitModalButton, styles.exitModalButtonGhost]}
              >
                <Text style={styles.exitModalGhostText}>{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setExitConfirmVisible(false);
                  forceClose();
                }}
                style={[styles.exitModalButton, styles.exitModalButtonDanger]}
              >
                <Text style={styles.exitModalDangerText}>{t("story.editor.exit")}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {republishSourceStory ? (
        <View pointerEvents="none" style={styles.hiddenCaptureLayer}>
          <ViewShot
            ref={sourceCaptureRef}
            options={{ format: "png", quality: 1, result: "tmpfile" }}
            style={[
              styles.hiddenCaptureShot,
              { width: hiddenCaptureWidth, height: hiddenCaptureHeight },
            ]}
          >
            <View style={styles.hiddenCaptureSurface}>
              <LookLiveCanvas
                story={republishSourceStory}
                width={hiddenCaptureWidth}
                height={hiddenCaptureHeight}
                paused
                gesturesEnabled={false}
                onMediaReady={() => setSourceMediaReady(true)}
              />
            </View>
          </ViewShot>
        </View>
      ) : null}
    </FullScreenContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: APP_FULLSCREEN_STATUS_BG,
  },
  screen: {
    flex: 1,
    backgroundColor: APP_FULLSCREEN_STATUS_BG,
  },
  preparingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 60,
    backgroundColor: "rgba(6,8,12,0.92)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  preparingText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  editorArea: {
    flex: 1,
    marginTop: 8,
    borderRadius: 30,
    overflow: "hidden",
  },
  verticalGuide: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "50%",
    width: 1,
    marginLeft: -0.5,
    backgroundColor: "rgba(255,255,255,0.52)",
    borderRadius: 999,
  },
  horizontalGuide: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    height: 1,
    marginTop: -0.5,
    backgroundColor: "rgba(255,255,255,0.52)",
    borderRadius: 999,
  },
  saveToast: {
    position: "absolute",
    left: "50%",
    bottom: 28,
    transform: [{ translateX: -82 }],
    minWidth: 164,
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 14,
    backgroundColor: "rgba(15,23,32,0.92)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  saveToastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  exitModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.56)",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
  },
  exitModalCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#0F1720",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 36,
  alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24,
},
  exitModalTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  exitModalText: {
    marginTop: 8,
    color: "rgba(255,255,255,0.72)",
    fontSize: 14,
    lineHeight: 20,
  },
  exitModalActions: {
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  exitModalButton: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  exitModalButtonGhost: {
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  exitModalButtonDanger: {
    backgroundColor: "#FFFFFF",
  },
  exitModalGhostText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  exitModalDangerText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
  },
  hiddenCaptureLayer: {
    position: "absolute",
    left: -9999,
    top: 0,
    opacity: 0.01,
  },
  hiddenCaptureShot: {
    backgroundColor: "#06080C",
  },
  hiddenCaptureSurface: {
    flex: 1,
    borderRadius: 30,
    overflow: "hidden",
    backgroundColor: "#06080C",
  },
});

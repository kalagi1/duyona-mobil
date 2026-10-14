const createSnapshot = (state) => ({
  media: state?.media ? { ...state.media } : null,
  mall: state?.mall
    ? {
        selectedMall: state.mall.selectedMall ? { ...state.mall.selectedMall } : null,
        isPinned: !!state.mall.isPinned,
      }
    : {
        selectedMall: null,
        isPinned: false,
      },
  overlays: Array.isArray(state?.overlays)
    ? state.overlays.map((overlay) => ({
        ...overlay,
        position: overlay?.position ? { ...overlay.position } : { x: 0.5, y: 0.5 },
        meta: overlay?.meta ? JSON.parse(JSON.stringify(overlay.meta)) : undefined,
      }))
    : [],
  selectedOverlayId: state?.selectedOverlayId || null,
  ui: state?.ui ? { ...state.ui } : undefined,
});

export const createEmptyStoryEditorState = () => ({
  media: null,
  mall: {
    selectedMall: null,
    isPinned: false,
  },
  overlays: [],
  selectedOverlayId: null,
  ui: {
    mode: "idle",
    isSaving: false,
    isDirty: false,
  },
  history: {
    past: [],
    future: [],
  },
});

export const createOverlayId = (type = "overlay") =>
  `${String(type || "overlay")}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const pushHistory = (state) => ({
  ...state,
  history: {
    past: [...state.history.past, createSnapshot(state)].slice(-40),
    future: [],
  },
});

const getNextZIndex = (overlays = []) =>
  overlays.reduce((max, overlay) => Math.max(max, Number(overlay?.zIndex || 0)), 0) + 1;

const replaceOverlaysByType = (state, type, nextItems) => {
  const preserved = state.overlays.filter((overlay) => overlay?.type !== type);
  return [...preserved, ...nextItems].sort(
    (a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0)
  );
};

const syncMallState = (state) => {
  const selectedMall = state?.mall?.selectedMall || null;
  const mallPinOverlay = (state?.overlays || []).find((overlay) => overlay?.type === "mall-pin");
  const isPinned = Boolean(
    selectedMall?.id &&
      mallPinOverlay?.mall?.id &&
      String(selectedMall.id) === String(mallPinOverlay.mall.id)
  );

  return {
    ...state,
    mall: {
      selectedMall,
      isPinned,
    },
  };
};

export function storyEditorReducer(state, action) {
  switch (action.type) {
    case "RESET":
      return syncMallState({
        ...createEmptyStoryEditorState(),
        ...(action.payload || {}),
      });
    case "SET_MEDIA": {
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        media: action.payload ? { ...(action.payload || {}) } : null,
      });
    }
    case "PATCH_MEDIA": {
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        media: {
          ...(state.media || {}),
          ...(action.payload || {}),
        },
      });
    }
    case "SYNC_MEDIA": {
      return syncMallState({
        ...state,
        media: {
          ...(state.media || {}),
          ...(action.payload || {}),
        },
      });
    }
    case "SET_SELECTED_MALL": {
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        mall: {
          ...(next.mall || {}),
          selectedMall: action.payload ? { ...(action.payload || {}) } : null,
        },
        ui: {
          ...(next.ui || {}),
          isDirty: true,
        },
      });
    }
    case "SET_SELECTED_OVERLAY":
      return {
        ...state,
        selectedOverlayId: action.payload || null,
      };
    case "PATCH_UI":
      return {
        ...state,
        ui: {
          ...(state.ui || {}),
          ...(action.payload || {}),
        },
      };
    case "UPSERT_OVERLAY": {
      const overlay = action.payload;
      if (!overlay?.id) return state;
      const next = pushHistory(state);
      const exists = next.overlays.some((item) => item.id === overlay.id);
      const overlays = exists
        ? next.overlays.map((item) => (item.id === overlay.id ? { ...item, ...overlay } : item))
        : [
            ...next.overlays,
            {
              ...overlay,
              zIndex: Number(overlay?.zIndex || 0) || getNextZIndex(next.overlays),
            },
          ];
      return syncMallState({
        ...next,
        overlays: overlays.sort((a, b) => Number(a?.zIndex || 0) - Number(b?.zIndex || 0)),
        selectedOverlayId: overlay.id,
        ui: {
          ...(next.ui || {}),
          isDirty: true,
        },
      });
    }
    case "REMOVE_OVERLAY": {
      const id = action.payload;
      if (!id) return state;
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        overlays: next.overlays.filter((item) => item.id !== id),
        selectedOverlayId: next.selectedOverlayId === id ? null : next.selectedOverlayId,
        ui: {
          ...(next.ui || {}),
          isDirty: true,
        },
      });
    }
    case "REPLACE_OVERLAYS_OF_TYPE": {
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        overlays: replaceOverlaysByType(next, action.overlayType, action.payload || []),
        selectedOverlayId:
          next.selectedOverlayId &&
          (action.payload || []).some((item) => item.id === next.selectedOverlayId)
            ? next.selectedOverlayId
            : null,
        ui: {
          ...(next.ui || {}),
          isDirty: true,
        },
      });
    }
    case "BRING_TO_FRONT": {
      const id = action.payload;
      if (!id) return state;
      const next = pushHistory(state);
      return syncMallState({
        ...next,
        overlays: next.overlays.map((item) =>
          item.id === id ? { ...item, zIndex: getNextZIndex(next.overlays) } : item
        ),
        selectedOverlayId: id,
        ui: {
          ...(next.ui || {}),
          isDirty: true,
        },
      });
    }
    case "UNDO": {
      const previous = state.history.past[state.history.past.length - 1];
      if (!previous) return state;
      const currentSnapshot = createSnapshot(state);
      return syncMallState({
        ...previous,
        history: {
          past: state.history.past.slice(0, -1),
          future: [currentSnapshot, ...state.history.future].slice(0, 40),
        },
      });
    }
    case "REDO": {
      const nextSnapshot = state.history.future[0];
      if (!nextSnapshot) return state;
      const currentSnapshot = createSnapshot(state);
      return syncMallState({
        ...nextSnapshot,
        history: {
          past: [...state.history.past, currentSnapshot].slice(-40),
          future: state.history.future.slice(1),
        },
      });
    }
    default:
      return state;
  }
}

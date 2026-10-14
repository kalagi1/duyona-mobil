const clamp01 = (value, fallback = 0.5) => {
  const next = Number(value);
  if (!Number.isFinite(next)) return fallback;
  return Math.max(0, Math.min(1, next));
};

const baseMediaId = () =>
  `grid-media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const GRID_TEMPLATE_PRESETS = {
  2: [
    {
      id: "grid-2-split-v",
      label: "2’li",
      slots: [
        { x: 0, y: 0, w: 0.5, h: 1 },
        { x: 0.5, y: 0, w: 0.5, h: 1 },
      ],
    },
    {
      id: "grid-2-split-h",
      label: "Üst/Alt",
      slots: [
        { x: 0, y: 0, w: 1, h: 0.5 },
        { x: 0, y: 0.5, w: 1, h: 0.5 },
      ],
    },
  ],
  3: [
    {
      id: "grid-3-columns",
      label: "3’lü",
      slots: [
        { x: 0, y: 0, w: 1 / 3, h: 1 },
        { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
        { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
      ],
    },
    {
      id: "grid-3-top-bottom",
      label: "Hero",
      slots: [
        { x: 0, y: 0, w: 1, h: 0.56 },
        { x: 0, y: 0.56, w: 0.5, h: 0.44 },
        { x: 0.5, y: 0.56, w: 0.5, h: 0.44 },
      ],
    },
    {
      id: "grid-3-left-stack",
      label: "Stack",
      slots: [
        { x: 0, y: 0, w: 0.56, h: 1 },
        { x: 0.56, y: 0, w: 0.44, h: 0.5 },
        { x: 0.56, y: 0.5, w: 0.44, h: 0.5 },
      ],
    },
  ],
  4: [
    {
      id: "grid-4-quad",
      label: "Dörtlü",
      slots: [
        { x: 0, y: 0, w: 0.5, h: 0.5 },
        { x: 0.5, y: 0, w: 0.5, h: 0.5 },
        { x: 0, y: 0.5, w: 0.5, h: 0.5 },
        { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
      ],
    },
    {
      id: "grid-4-mosaic",
      label: "Mosaic",
      slots: [
        { x: 0, y: 0, w: 0.58, h: 0.58 },
        { x: 0.58, y: 0, w: 0.42, h: 0.29 },
        { x: 0.58, y: 0.29, w: 0.42, h: 0.29 },
        { x: 0, y: 0.58, w: 1, h: 0.42 },
      ],
    },
  ],
  5: [
    {
      id: "grid-5-pinterest",
      label: "Canvas",
      slots: [
        { x: 0, y: 0, w: 1, h: 0.46 },
        { x: 0, y: 0.46, w: 0.5, h: 0.27 },
        { x: 0.5, y: 0.46, w: 0.5, h: 0.27 },
        { x: 0, y: 0.73, w: 0.5, h: 0.27 },
        { x: 0.5, y: 0.73, w: 0.5, h: 0.27 },
      ],
    },
  ],
};

export const buildGridMediaItems = (items = []) =>
  (Array.isArray(items) ? items : [])
    .filter((item) => item?.uri)
    .map((item, index) => ({
      id: item?.id || baseMediaId(),
      slotIndex: index,
      uri: item.uri,
      type: item.type || "image",
      width: Number(item?.width) || null,
      height: Number(item?.height) || null,
      duration: Number(item?.duration) || null,
      scale: Number(item?.scale || 1) || 1,
      translateX: Number(item?.translateX || 0) || 0,
      translateY: Number(item?.translateY || 0) || 0,
      rotation: Number(item?.rotation || 0) || 0,
      focalX: clamp01(item?.focalX, 0.5),
      focalY: clamp01(item?.focalY, 0.5),
    }));

export const getGridTemplatesForCount = (count = 0) => {
  if (count <= 1) return [];
  if (GRID_TEMPLATE_PRESETS[count]) return GRID_TEMPLATE_PRESETS[count];
  return GRID_TEMPLATE_PRESETS[5];
};

export const getDefaultGridTemplateId = (count = 0) => {
  const templates = getGridTemplatesForCount(count);
  return templates[0]?.id || null;
};

export const getGridTemplateById = (count = 0, templateId = null) => {
  const templates = getGridTemplatesForCount(count);
  return (
    templates.find((template) => String(template.id) === String(templateId)) ||
    templates[0] ||
    null
  );
};

export const getGridSlotsForTemplate = (count = 0, templateId = null) =>
  getGridTemplateById(count, templateId)?.slots || [];


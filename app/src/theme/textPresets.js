// Shared by book-note and poem posts. Font aliases stay stable for existing saved content.
export const TEXT_PRESETS = [
  {
    key: "neo",
    label: "Neo",
    style: {
      fontFamily: "StoryNeo",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.1,
    },
  },
  {
    key: "serif",
    label: "Serif",
    style: {
      fontFamily: "StorySerif",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.05,
    },
  },
  {
    key: "didot",
    label: "Didot",
    style: {
      fontFamily: "StoryDidot",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.2,
    },
  },
  {
    key: "condensed",
    label: "Poster",
    style: {
      fontFamily: "StoryCondensed",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.35,
    },
  },
  {
    key: "type",
    label: "Type",
    style: {
      fontFamily: "StoryType",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.1,
    },
  },
  {
    key: "marker",
    label: "Marker",
    style: {
      fontFamily: "StoryMarker",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0.15,
    },
  },
];

export const DEFAULT_TEXT_PRESET = TEXT_PRESETS[0];

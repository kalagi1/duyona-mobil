import React, { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Modal from "../../../app/components/AppModal";
import { WebView } from "react-native-webview";

const PRESET_SWATCHES = [
  "#FFFFFF", "#F8FAFC", "#E2E8F0", "#94A3B8", "#111827", "#000000",
  "#FF453A", "#F97316", "#FFD60A", "#84CC16", "#30D158", "#14B8A6",
  "#22D3EE", "#0A84FF", "#6366F1", "#8B5CF6", "#EC4899", "#FB7185",
];

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPickerHtml({ initialColor, imageUri, canSampleFromImage }) {
  const safeImageUri = JSON.stringify(imageUri || "");
  const safeInitialColor = JSON.stringify(initialColor || "#FFFFFF");
  const safeCanSample = canSampleFromImage ? "true" : "false";

  return `
<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <style>
      :root { color-scheme: dark; }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0b1118;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        overflow: hidden;
      }
      * { box-sizing: border-box; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
      .wrap {
        width: 100%;
        height: 100%;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .tabs {
        display: flex;
        gap: 8px;
      }
      .tab {
        flex: 1;
        height: 42px;
        border-radius: 999px;
        border: 1px solid rgba(255,255,255,0.08);
        background: rgba(255,255,255,0.06);
        color: rgba(255,255,255,0.78);
        font-size: 14px;
        font-weight: 700;
      }
      .tab.active {
        background: #ffffff;
        color: #111827;
      }
      .preview {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 52px;
        padding: 0 2px;
      }
      .preview-swatch {
        width: 32px;
        height: 32px;
        border-radius: 16px;
        border: 1px solid rgba(255,255,255,0.18);
        flex-shrink: 0;
      }
      .preview-text {
        color: #fff;
        font-size: 15px;
        font-weight: 700;
      }
      .hidden { display: none !important; }
      .panel {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .color-panel {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .sv-wrap {
        position: relative;
        width: 100%;
        aspect-ratio: 1 / 1;
        border-radius: 22px;
        overflow: hidden;
        border: 1px solid rgba(255,255,255,0.08);
      }
      .sv-base, .sv-white, .sv-black, .sv-cursor {
        position: absolute;
        inset: 0;
      }
      .sv-white {
        background: linear-gradient(90deg, #fff 0%, rgba(255,255,255,0) 100%);
      }
      .sv-black {
        background: linear-gradient(180deg, rgba(0,0,0,0) 0%, #000 100%);
      }
      .sv-cursor {
        inset: auto;
        width: 22px;
        height: 22px;
        border-radius: 11px;
        border: 2px solid #fff;
        box-shadow: 0 3px 12px rgba(0,0,0,0.28);
        pointer-events: none;
        transform: translate(-11px, -11px);
      }
      .hue-wrap {
        position: relative;
        height: 20px;
        border-radius: 999px;
        overflow: hidden;
        border: 1px solid rgba(255,255,255,0.08);
        background: linear-gradient(90deg, #f00 0%, #ff0 17%, #0f0 34%, #0ff 51%, #00f 68%, #f0f 85%, #f00 100%);
      }
      .hue-slider {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
      }
      .hue-thumb {
        position: absolute;
        top: 50%;
        width: 18px;
        height: 18px;
        border-radius: 9px;
        border: 2px solid #fff;
        background: transparent;
        pointer-events: none;
        transform: translate(-9px, -9px);
        box-shadow: 0 3px 12px rgba(0,0,0,0.28);
      }
      .swatches {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 10px;
      }
      .swatch {
        width: 100%;
        aspect-ratio: 1 / 1;
        border-radius: 999px;
        border: 1.5px solid rgba(255,255,255,0.16);
      }
      .swatch.active {
        border: 2px solid #fff;
        transform: scale(1.06);
      }
      .image-panel {
        flex: 1;
        min-height: 0;
        border-radius: 22px;
        overflow: hidden;
        border: 1px solid rgba(255,255,255,0.08);
        background: rgba(255,255,255,0.04);
        position: relative;
      }
      .image-canvas {
        width: 100%;
        height: 100%;
        display: block;
        touch-action: none;
      }
      .image-empty {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        color: rgba(255,255,255,0.64);
        padding: 24px;
        font-size: 14px;
        line-height: 20px;
      }
      .image-crosshair {
        position: absolute;
        width: 34px;
        height: 34px;
        border-radius: 17px;
        border: 2px solid rgba(255,255,255,0.92);
        box-shadow: 0 4px 16px rgba(0,0,0,0.34);
        pointer-events: none;
        transform: translate(-17px, -17px);
      }
      .hint {
        color: rgba(255,255,255,0.56);
        font-size: 12px;
        line-height: 17px;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="tabs">
        <button id="paletteTab" class="tab active" type="button">Palet</button>
        <button id="photoTab" class="tab" type="button">Fotoğraftan Seç</button>
      </div>
      <div class="preview">
        <div id="previewSwatch" class="preview-swatch"></div>
        <div id="previewText" class="preview-text"></div>
      </div>
      <div id="palettePanel" class="panel color-panel">
        <div id="svWrap" class="sv-wrap">
          <div id="svBase" class="sv-base"></div>
          <div class="sv-white"></div>
          <div class="sv-black"></div>
          <div id="svCursor" class="sv-cursor"></div>
        </div>
        <div class="hue-wrap">
          <input id="hueSlider" class="hue-slider" type="range" min="0" max="360" step="1" value="0" />
          <div id="hueThumb" class="hue-thumb"></div>
        </div>
        <div id="swatches" class="swatches"></div>
      </div>
      <div id="photoPanel" class="panel hidden">
        <div class="image-panel">
          <canvas id="imageCanvas" class="image-canvas"></canvas>
          <div id="imageEmpty" class="image-empty">Fotoğraf üstünden renk seçmek için görsele dokun.</div>
          <div id="imageCrosshair" class="image-crosshair hidden"></div>
        </div>
        <div class="hint">Görsel üzerinde dokunduğun noktadaki renk çizim rengine dönüşür.</div>
      </div>
    </div>
    <script>
      const PRESET_SWATCHES = ${JSON.stringify(PRESET_SWATCHES)};
      const imageUri = ${safeImageUri};
      const canSampleFromImage = ${safeCanSample};
      const initialColor = ${safeInitialColor};
      const bridge = window.ReactNativeWebView;
      const paletteTab = document.getElementById("paletteTab");
      const photoTab = document.getElementById("photoTab");
      const palettePanel = document.getElementById("palettePanel");
      const photoPanel = document.getElementById("photoPanel");
      const previewSwatch = document.getElementById("previewSwatch");
      const previewText = document.getElementById("previewText");
      const svWrap = document.getElementById("svWrap");
      const svBase = document.getElementById("svBase");
      const svCursor = document.getElementById("svCursor");
      const hueSlider = document.getElementById("hueSlider");
      const hueThumb = document.getElementById("hueThumb");
      const swatches = document.getElementById("swatches");
      const imageCanvas = document.getElementById("imageCanvas");
      const imageEmpty = document.getElementById("imageEmpty");
      const imageCrosshair = document.getElementById("imageCrosshair");
      const imageCtx = imageCanvas.getContext("2d", { willReadFrequently: true });

      let mode = "palette";
      let hue = 0;
      let saturation = 1;
      let value = 1;
      let currentColor = initialColor || "#FFFFFF";
      let imageLoaded = false;

      function post(message) {
        if (!bridge) return;
        bridge.postMessage(JSON.stringify(message));
      }

      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }

      function hsvToRgb(h, s, v) {
        let r = 0, g = 0, b = 0;
        const i = Math.floor(h / 60) % 6;
        const f = h / 60 - Math.floor(h / 60);
        const p = v * (1 - s);
        const q = v * (1 - f * s);
        const t = v * (1 - (1 - f) * s);
        switch (i) {
          case 0: r = v; g = t; b = p; break;
          case 1: r = q; g = v; b = p; break;
          case 2: r = p; g = v; b = t; break;
          case 3: r = p; g = q; b = v; break;
          case 4: r = t; g = p; b = v; break;
          case 5: r = v; g = p; b = q; break;
        }
        return {
          r: Math.round(r * 255),
          g: Math.round(g * 255),
          b: Math.round(b * 255),
        };
      }

      function rgbToHex(r, g, b) {
        const toHex = (value) => value.toString(16).padStart(2, "0").toUpperCase();
        return "#" + toHex(r) + toHex(g) + toHex(b);
      }

      function hexToRgb(hex) {
        const value = String(hex || "").replace("#", "").trim();
        if (value.length === 3) {
          const r = parseInt(value[0] + value[0], 16);
          const g = parseInt(value[1] + value[1], 16);
          const b = parseInt(value[2] + value[2], 16);
          return { r, g, b };
        }
        if (value.length !== 6) return { r: 255, g: 255, b: 255 };
        return {
          r: parseInt(value.slice(0, 2), 16),
          g: parseInt(value.slice(2, 4), 16),
          b: parseInt(value.slice(4, 6), 16),
        };
      }

      function rgbToHsv(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        let h = 0;
        if (delta) {
          if (max === r) h = 60 * (((g - b) / delta) % 6);
          else if (max === g) h = 60 * (((b - r) / delta) + 2);
          else h = 60 * (((r - g) / delta) + 4);
        }
        if (h < 0) h += 360;
        const s = max === 0 ? 0 : delta / max;
        const v = max;
        return { h, s, v };
      }

      function updatePreview(color) {
        currentColor = color;
        previewSwatch.style.backgroundColor = color;
        previewText.textContent = color;
        [...swatches.children].forEach((node) => {
          node.classList.toggle("active", node.dataset.color === color);
        });
        post({ type: "color", color });
      }

      function renderSvBase() {
        const hueRgb = hsvToRgb(hue, 1, 1);
        svBase.style.backgroundColor = rgbToHex(hueRgb.r, hueRgb.g, hueRgb.b);
        const bounds = svWrap.getBoundingClientRect();
        const x = saturation * bounds.width;
        const y = (1 - value) * bounds.height;
        svCursor.style.left = x + "px";
        svCursor.style.top = y + "px";
      }

      function renderHueThumb() {
        const bounds = hueSlider.getBoundingClientRect();
        const x = (hue / 360) * bounds.width;
        hueThumb.style.left = x + "px";
      }

      function syncFromCurrentColor() {
        const rgb = hexToRgb(currentColor);
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        hue = hsv.h;
        saturation = hsv.s;
        value = hsv.v;
        hueSlider.value = String(hue);
        renderSvBase();
        renderHueThumb();
        updatePreview(currentColor);
      }

      function applySvFromTouch(clientX, clientY) {
        const bounds = svWrap.getBoundingClientRect();
        const x = clamp(clientX - bounds.left, 0, bounds.width);
        const y = clamp(clientY - bounds.top, 0, bounds.height);
        saturation = bounds.width ? x / bounds.width : 1;
        value = bounds.height ? 1 - y / bounds.height : 1;
        const rgb = hsvToRgb(hue, saturation, value);
        const next = rgbToHex(rgb.r, rgb.g, rgb.b);
        renderSvBase();
        updatePreview(next);
      }

      function bindSvEvents() {
        let active = false;
        const start = (event) => {
          active = true;
          const touch = event.touches ? event.touches[0] : event;
          applySvFromTouch(touch.clientX, touch.clientY);
          event.preventDefault();
        };
        const move = (event) => {
          if (!active) return;
          const touch = event.touches ? event.touches[0] : event;
          applySvFromTouch(touch.clientX, touch.clientY);
          event.preventDefault();
        };
        const end = () => {
          active = false;
        };
        svWrap.addEventListener("mousedown", start);
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", end);
        svWrap.addEventListener("touchstart", start, { passive: false });
        svWrap.addEventListener("touchmove", move, { passive: false });
        window.addEventListener("touchend", end);
      }

      function renderSwatches() {
        PRESET_SWATCHES.forEach((color) => {
          const button = document.createElement("button");
          button.className = "swatch";
          button.style.backgroundColor = color;
          button.dataset.color = color;
          button.type = "button";
          button.addEventListener("click", () => {
            updatePreview(color);
            syncFromCurrentColor();
          });
          swatches.appendChild(button);
        });
      }

      function setMode(nextMode) {
        mode = nextMode;
        const paletteActive = mode === "palette";
        palettePanel.classList.toggle("hidden", !paletteActive);
        photoPanel.classList.toggle("hidden", paletteActive);
        paletteTab.classList.toggle("active", paletteActive);
        photoTab.classList.toggle("active", !paletteActive);
      }

      function resizeImageCanvas() {
        const bounds = imageCanvas.getBoundingClientRect();
        imageCanvas.width = Math.max(1, Math.round(bounds.width * window.devicePixelRatio));
        imageCanvas.height = Math.max(1, Math.round(bounds.height * window.devicePixelRatio));
      }

      function drawImageToCanvas(image) {
        resizeImageCanvas();
        const { width, height } = imageCanvas;
        imageCtx.clearRect(0, 0, width, height);
        const imageRatio = image.width / image.height;
        const canvasRatio = width / height;
        let drawWidth = width;
        let drawHeight = height;
        let offsetX = 0;
        let offsetY = 0;
        if (imageRatio > canvasRatio) {
          drawHeight = height;
          drawWidth = drawHeight * imageRatio;
          offsetX = (width - drawWidth) / 2;
        } else {
          drawWidth = width;
          drawHeight = drawWidth / imageRatio;
          offsetY = (height - drawHeight) / 2;
        }
        imageCtx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
        imageLoaded = true;
        imageEmpty.classList.add("hidden");
      }

      function loadImageSampler() {
        if (!canSampleFromImage || !imageUri) {
          imageEmpty.textContent = "Bu medyada fotoğraftan renk seçimi kullanılamıyor.";
          imageEmpty.classList.remove("hidden");
          return;
        }
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => drawImageToCanvas(image);
        image.onerror = () => {
          imageLoaded = false;
          imageEmpty.textContent = "Fotoğraf yüklenemedi. Paletten seçim yapabilirsin.";
          imageEmpty.classList.remove("hidden");
        };
        image.src = imageUri;
      }

      function sampleImageAt(clientX, clientY) {
        if (!imageLoaded) return;
        const bounds = imageCanvas.getBoundingClientRect();
        const x = clamp((clientX - bounds.left) * window.devicePixelRatio, 0, imageCanvas.width - 1);
        const y = clamp((clientY - bounds.top) * window.devicePixelRatio, 0, imageCanvas.height - 1);
        const pixel = imageCtx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        const next = rgbToHex(pixel[0], pixel[1], pixel[2]);
        imageCrosshair.classList.remove("hidden");
        imageCrosshair.style.left = (clientX - bounds.left) + "px";
        imageCrosshair.style.top = (clientY - bounds.top) + "px";
        updatePreview(next);
        syncFromCurrentColor();
      }

      function bindImageEvents() {
        let active = false;
        const start = (event) => {
          const touch = event.touches ? event.touches[0] : event;
          active = true;
          sampleImageAt(touch.clientX, touch.clientY);
          event.preventDefault();
        };
        const move = (event) => {
          if (!active) return;
          const touch = event.touches ? event.touches[0] : event;
          sampleImageAt(touch.clientX, touch.clientY);
          event.preventDefault();
        };
        const end = () => {
          active = false;
        };
        imageCanvas.addEventListener("mousedown", start);
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", end);
        imageCanvas.addEventListener("touchstart", start, { passive: false });
        imageCanvas.addEventListener("touchmove", move, { passive: false });
        window.addEventListener("touchend", end);
      }

      paletteTab.addEventListener("click", () => setMode("palette"));
      photoTab.addEventListener("click", () => setMode("photo"));
      hueSlider.addEventListener("input", (event) => {
        hue = Number(event.target.value || 0);
        renderHueThumb();
        renderSvBase();
        const rgb = hsvToRgb(hue, saturation, value);
        updatePreview(rgbToHex(rgb.r, rgb.g, rgb.b));
      });
      window.addEventListener("resize", () => {
        renderHueThumb();
        renderSvBase();
        if (imageLoaded) {
          loadImageSampler();
        }
      });

      renderSwatches();
      bindSvEvents();
      bindImageEvents();
      loadImageSampler();
      syncFromCurrentColor();
      post({ type: "ready" });
    </script>
  </body>
</html>
  `;
}

function StoryDrawColorPickerModal({
  visible,
  color,
  mediaUri,
  mediaType,
  onClose,
  onSelectColor,
}) {
  const [webKey, setWebKey] = useState(0);

  const html = useMemo(
    () =>
      buildPickerHtml({
        initialColor: color || "#FFFFFF",
        imageUri: mediaUri || "",
        canSampleFromImage: mediaType !== "video" && !!mediaUri,
      }),
    [color, mediaType, mediaUri, webKey]
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Renk Seç</Text>
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setWebKey((value) => value + 1)}
                style={styles.ghostBtn}
              >
                <Text style={styles.ghostText}>Sıfırla</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeText}>Kapat</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.webWrap}>
            <WebView
              key={webKey}
              originWhitelist={["*"]}
              source={{ html, baseUrl: "" }}
              style={styles.webview}
              scrollEnabled={false}
              bounces={false}
              javaScriptEnabled
              domStorageEnabled
              allowFileAccess
              allowingReadAccessToURL={"*"}
              allowUniversalAccessFromFileURLs
              onMessage={(event) => {
                try {
                  const data = JSON.parse(event?.nativeEvent?.data || "{}");
                  if (data?.type === "color" && data?.color) {
                    onSelectColor?.(data.color);
                  }
                } catch (_error) {
                  // no-op
                }
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.52)",
    justifyContent: "flex-end",
    paddingHorizontal: 0,
  },
  card: {
    borderRadius: 0,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#0B1118",
    padding: 16,
    gap: 12,
    height: "74%",
  width: "100%", maxWidth: 560, alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 36,
},
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ghostBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  ghostText: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 13,
    fontWeight: "700",
  },
  closeBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  webWrap: {
    flex: 1,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#0B1118",
  },
  webview: {
    flex: 1,
    backgroundColor: "#0B1118",
  },
});

export default memo(StoryDrawColorPickerModal);

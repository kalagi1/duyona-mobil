export interface CaptureCapabilities {
  readonly front: { readonly available: boolean; readonly flash: boolean; readonly zoom: boolean };
  readonly back: { readonly available: boolean; readonly flash: boolean; readonly zoom: boolean };
}

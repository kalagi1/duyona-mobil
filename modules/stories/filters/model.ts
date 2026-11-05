export const FILTERS = ['Natural', 'Warm', 'Cool', 'Vintage', 'Cinematic', 'B&W'] as const;
export type FilterName = typeof FILTERS[number];
export type FilterSettings = Readonly<{ preset: FilterName; intensity: number; brightness: number; contrast: number; saturation: number; temperature: number; sharpness: number }>;
export const ORIGINAL: FilterSettings = { preset: 'Natural', intensity: 1, brightness: 0, contrast: 0, saturation: 0, temperature: 0, sharpness: 0 };
export function validateFilter(value: FilterSettings) {
 if (!value || !FILTERS.includes(value.preset) || !Number.isFinite(value.intensity) || value.intensity < 0 || value.intensity > 1 || !Number.isFinite(value.sharpness) || value.sharpness < 0 || value.sharpness > 1 || ![value.brightness,value.contrast,value.saturation,value.temperature].every(n=>Number.isFinite(n)&&n>=-1&&n<=1)) throw Error('Geçersiz filtre ayarı.');
}
const looks: Record<FilterName, readonly number[]> = { Natural:[0,0,0,0], Warm:[.015,.04,.08,.25], Cool:[0,.04,.02,-.25], Vintage:[.025,-.12,-.25,.22], Cinematic:[-.02,.18,-.22,-.08], 'B&W':[0,.08,-1,0] };
export function filterParameters(settings: FilterSettings = ORIGINAL) {
 validateFilter(settings); const p=looks[settings.preset],i=settings.intensity;
 return { brightness:Math.max(-.5,Math.min(.5,p[0]*i+settings.brightness*.3)),contrast:Math.max(.3,1+p[1]*i+settings.contrast*.6),saturation:Math.max(0,1+p[2]*i+settings.saturation),temperature:Math.max(-1,Math.min(1,p[3]*i+settings.temperature)),sharpness:settings.sharpness };
}
export const originalFilter = (settings?: FilterSettings) => JSON.stringify(filterParameters(settings)) === JSON.stringify(filterParameters());

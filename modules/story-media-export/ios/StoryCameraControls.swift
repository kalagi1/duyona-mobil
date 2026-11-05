import AVFoundation
import ExpoCamera

enum StoryCameraControls {
    static func device(_ camera: CameraView) throws -> AVCaptureDevice {
        guard let device = camera.session?.inputs.compactMap({ $0 as? AVCaptureDeviceInput }).first(where: { $0.device.hasMediaType(.video) })?.device else {
            throw StoryExportError("Kamera hazır değil.")
        }
        return device
    }

    static func capabilities(_ camera: CameraView) throws -> [String: Any] {
        let device = try device(camera)
        return [
            "focus": device.isFocusPointOfInterestSupported && device.isFocusModeSupported(.continuousAutoFocus),
            "exposure": device.minExposureTargetBias < 0 && device.maxExposureTargetBias > 0,
            "portrait": StoryPhotoEffects.portraitAvailable
        ]
    }

    static func focus(_ device: AVCaptureDevice, at point: CGPoint) throws {
        guard device.isFocusPointOfInterestSupported && device.isFocusModeSupported(.continuousAutoFocus) else { return }
        try device.lockForConfiguration()
        defer { device.unlockForConfiguration() }
        device.focusPointOfInterest = point
        device.focusMode = .continuousAutoFocus
        if device.isExposurePointOfInterestSupported && device.isExposureModeSupported(.continuousAutoExposure) {
            device.exposurePointOfInterest = point
            device.exposureMode = .continuousAutoExposure
        }
    }

    static func expose(_ device: AVCaptureDevice, bias: Double) throws -> Double {
        guard bias.isFinite, device.minExposureTargetBias < 0, device.maxExposureTargetBias > 0 else {
            throw StoryExportError("Pozlama ayarı kullanılamıyor.")
        }
        let value = min(max(Float(bias), device.minExposureTargetBias), device.maxExposureTargetBias)
        try device.lockForConfiguration()
        defer { device.unlockForConfiguration() }
        device.setExposureTargetBias(value, completionHandler: nil)
        return Double(value)
    }
}

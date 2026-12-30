import AVFoundation
import CoreImage
import CoreMedia
import Foundation

// Bounded, video-only preview. No audio capture, encoding to disk or streaming.
// start/stop share a serial queue because AVCaptureSession can block for a while.
final class PreviewCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let device: AVCaptureDevice
    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let control = DispatchQueue(label: "one80.camera.session", qos: .userInitiated)
    private let frames = DispatchQueue(label: "one80.camera.frames", qos: .userInitiated)
    private let context = CIContext(options: [.cacheIntermediates: false])
    private let rgb = CGColorSpaceCreateDeviceRGB()
    private var nextFrame: TimeInterval = 0
    private let lock = NSLock()
    private var latest: String?

    init(device: AVCaptureDevice) {
        self.device = device
        super.init()
    }

    func start(onError: @escaping (String) -> Void) {
        control.async { [self] in
            do {
                let input = try AVCaptureDeviceInput(device: device)
                guard session.canAddInput(input) else {
                    onError("Cannot open this video input. Check whether another app is using it.")
                    return
                }
                session.addInput(input)
                if session.canSetSessionPreset(.hd1280x720) { session.sessionPreset = .hd1280x720 }
                guard session.canAddOutput(output) else {
                    onError("This camera does not support the rehearsal preview.")
                    return
                }
                output.alwaysDiscardsLateVideoFrames = true
                output.setSampleBufferDelegate(self, queue: frames)
                session.addOutput(output)
                session.startRunning()
                if !session.isRunning { onError("The camera did not start. Check its connection.") }
            } catch {
                onError(error.localizedDescription)
            }
        }
    }

    func stop() {
        control.async { [self] in
            output.setSampleBufferDelegate(nil, queue: nil)
            if session.isRunning { session.stopRunning() }
        }
    }

    // The WebKit consumer can only request the newest frame.
    func takeFrame() -> String? {
        lock.lock()
        defer { lock.unlock() }
        let value = latest
        latest = nil
        return value
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer,
                       from connection: AVCaptureConnection) {
        let now = ProcessInfo.processInfo.systemUptime
        guard now >= nextFrame, let pixel = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        nextFrame = now + 0.1
        autoreleasepool {
            let image = CIImage(cvPixelBuffer: pixel)
            let scale = min(1.0, 960.0 / max(image.extent.width, image.extent.height))
            let preview = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
            guard let jpeg = context.jpegRepresentation(of: preview, colorSpace: rgb, options: [:]) else { return }
            let encoded = "data:image/jpeg;base64," + jpeg.base64EncodedString()
            lock.lock()
            latest = encoded
            lock.unlock()
        }
    }
}

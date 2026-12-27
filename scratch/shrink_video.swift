// Re-encodes a video as H.264 / AAC at a chosen bitrate, header first so browsers can start it while it loads.
// swift shrink_video.swift <in.mp4> <out.mp4> <video kbit/s> <audio kbit/s, 0 = no sound>        (macOS)
import AVFoundation
let a = CommandLine.arguments, src = AVURLAsset(url: URL(fileURLWithPath: a[1])), out = URL(fileURLWithPath: a[2])
try? FileManager.default.removeItem(at: out)
let v = src.tracks(withMediaType: .video)[0], s = a[4] == "0" ? nil : src.tracks(withMediaType: .audio).first
let rd = try AVAssetReader(asset: src), wr = try AVAssetWriter(outputURL: out, fileType: .mp4)
wr.shouldOptimizeForNetworkUse = true
let vo = AVAssetReaderTrackOutput(track: v, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange]); rd.add(vo)
let vi = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: Int(v.naturalSize.width), AVVideoHeightKey: Int(v.naturalSize.height), AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: Int(a[3])! * 1000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoH264EntropyModeKey: AVVideoH264EntropyModeCABAC, AVVideoMaxKeyFrameIntervalKey: 96]]); wr.add(vi)
var pairs: [(AVAssetReaderTrackOutput, AVAssetWriterInput)] = [(vo, vi)]
if let s = s { let o = AVAssetReaderTrackOutput(track: s, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM]); rd.add(o); let i = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: Int(a[4])! * 1000]); wr.add(i); pairs.append((o, i)) }
rd.startReading(); wr.startWriting(); wr.startSession(atSourceTime: .zero)
let g = DispatchGroup()
for (n, (o, i)) in pairs.enumerated() { g.enter(); i.requestMediaDataWhenReady(on: DispatchQueue(label: "q\(n)")) { while i.isReadyForMoreMediaData { if let b = o.copyNextSampleBuffer() { i.append(b) } else { i.markAsFinished(); g.leave(); return } } } }
g.wait(); let d = DispatchSemaphore(value: 0); wr.finishWriting { d.signal() }; d.wait()
print(wr.status == .completed ? "ok" : "failed \(String(describing: wr.error))", "fps", v.nominalFrameRate)

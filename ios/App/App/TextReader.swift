import CoreGraphics
import Foundation
import Vision

/// One word on the picture. Matches `OcrWord` in src/lib/ocrLayout.ts: pixels
/// from the top left, and confidence from 0 to 100.
struct ReadWord {
    let text: String
    let conf: Double
    let x0: Double
    let y0: Double
    let x1: Double
    let y1: Double
}

/// Reads text with Apple's Vision framework. It runs on the phone, works offline
/// and is free; the picture never leaves the device.
enum TextReader {
    static func words(in image: CGImage) throws -> [ReadWord] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["en-US"]
        // Gradebooks are mostly numbers and short codes ("M", "Ex", "18/20");
        // autocorrect would turn those into words.
        request.usesLanguageCorrection = false
        // Small table text on a tall screenshot is well under the default size.
        request.minimumTextHeight = 0
        try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])

        let width = Double(image.width)
        let height = Double(image.height)
        var words: [ReadWord] = []
        for line in request.results ?? [] {
            guard let best = line.topCandidates(1).first else { continue }
            let text = best.string
            var from = text.startIndex
            while let start = text[from...].firstIndex(where: { !$0.isWhitespace }) {
                let end = text[start...].firstIndex(where: { $0.isWhitespace }) ?? text.endIndex
                // Vision measures from the bottom left, as fractions of the picture.
                let box = (try? best.boundingBox(for: start..<end))?.boundingBox ?? line.boundingBox
                words.append(ReadWord(
                    text: String(text[start..<end]),
                    conf: Double(best.confidence) * 100,
                    x0: Double(box.minX) * width,
                    y0: (1 - Double(box.maxY)) * height,
                    x1: Double(box.maxX) * width,
                    y1: (1 - Double(box.minY)) * height
                ))
                from = end
            }
        }
        return words
    }
}

// Renders a PDF's first page as an AVIF at each of some widths, through macOS's
// own PDF renderer (Core Graphics, as Preview draws it), and prints the PDF's
// page count. euphonia-covers.mjs runs it, one book per pair, and an image is
// <out>-<width>.avif:
//   swift scripts/euphonia-covers.swift <width px,...> <quality 0-1> <in.pdf> <out> [<in.pdf> <out> ...]
import CoreGraphics
import Foundation
import ImageIO

let args = CommandLine.arguments
let widths = args.count > 1 ? args[1].split(separator: ",").compactMap { Int($0) } : []
guard args.count >= 5, (args.count - 3) % 2 == 0, !widths.isEmpty, let quality = Double(args[2]) else {
  FileHandle.standardError.write("usage: euphonia-covers.swift <width px,...> <quality 0-1> <in.pdf> <out> ...\n".data(using: .utf8)!)
  exit(2)
}

func fail(_ message: String) -> Never {
  FileHandle.standardError.write("euphonia-covers.swift: \(message)\n".data(using: .utf8)!)
  exit(1)
}

for i in stride(from: 3, to: args.count, by: 2) {
  let input = args[i]
  guard let pdf = CGPDFDocument(URL(fileURLWithPath: input) as CFURL), let page = pdf.page(at: 1) else { fail("can't open \(input)") }
  // The page as the reader sees it, its crop box. The books are set upright;
  // a turned page would need turning here too.
  let box = page.getBoxRect(.cropBox)
  guard page.rotationAngle % 360 == 0 else { fail("\(input)'s first page is turned \(page.rotationAngle)°") }
  for width in widths {
    let output = "\(args[i + 1])-\(width).avif"
    let scale = CGFloat(width) / box.width
    let height = Int((box.height * scale).rounded())
    guard let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                              space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { fail("no context") }
    // A PDF page is paper: white wherever it draws nothing.
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.interpolationQuality = .high
    // By hand, not getDrawingTransform, which never scales a page up.
    ctx.scaleBy(x: scale, y: CGFloat(height) / box.height)
    ctx.translateBy(x: -box.minX, y: -box.minY)
    ctx.drawPDFPage(page)
    guard let image = ctx.makeImage(),
          let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: output) as CFURL, "public.avif" as CFString, 1, nil) else { fail("can't write \(output)") }
    CGImageDestinationAddImage(out, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(out) else { fail("can't encode \(output)") }
  }
  print(pdf.numberOfPages)
}

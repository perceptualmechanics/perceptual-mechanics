// Renders a PDF's first page as an AVIF of a given width, through macOS's own
// PDF renderer (Core Graphics, as Preview draws it), and prints the PDF's page
// count and the image's size. euphonia-covers.mjs runs it, one book per pair:
//   swift scripts/euphonia-covers.swift <width px> <quality 0-1> <in.pdf> <out.avif> [<in.pdf> <out.avif> ...]
import CoreGraphics
import Foundation
import ImageIO

let args = CommandLine.arguments
guard args.count >= 5, (args.count - 3) % 2 == 0, let width = Int(args[1]), let quality = Double(args[2]) else {
  FileHandle.standardError.write("usage: euphonia-covers.swift <width px> <quality 0-1> <in.pdf> <out.avif> ...\n".data(using: .utf8)!)
  exit(2)
}

func fail(_ message: String) -> Never {
  FileHandle.standardError.write("euphonia-covers.swift: \(message)\n".data(using: .utf8)!)
  exit(1)
}

for i in stride(from: 3, to: args.count, by: 2) {
  let (input, output) = (args[i], args[i + 1])
  guard let pdf = CGPDFDocument(URL(fileURLWithPath: input) as CFURL), let page = pdf.page(at: 1) else { fail("can't open \(input)") }
  // The page as the reader sees it, its crop box. The books are set upright;
  // a turned page would need turning here too.
  let box = page.getBoxRect(.cropBox)
  guard page.rotationAngle % 360 == 0 else { fail("\(input)'s first page is turned \(page.rotationAngle)°") }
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
  print("\(pdf.numberOfPages) \(width) \(height)")
}

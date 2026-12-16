import CoreImage
let url = CommandLine.arguments[1], out = CommandLine.arguments[2]
let f = CIFilter(name: "CIQRCodeGenerator")!
f.setValue(url.data(using: .utf8), forKey: "inputMessage"); f.setValue("M", forKey: "inputCorrectionLevel")
let img = f.outputImage!
let modules = img.extent.width; let s = (820 / modules).rounded(.down)
let scaled = img.samplingNearest().transformed(by: CGAffineTransform(scaleX: s, y: s))
try! CIContext().writePNGRepresentation(of: scaled, to: URL(fileURLWithPath: out), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
print(modules, "modules,", scaled.extent.width, "px")

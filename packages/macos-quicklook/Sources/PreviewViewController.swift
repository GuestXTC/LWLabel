import Cocoa
import Quartz

/// Quick Look preview extension for `.lw` label designs. The Rust static
/// library linked into this target produces a PNG from the same SVG renderer
/// used by the Windows Explorer preview handler and the Linux thumbnailer.
final class PreviewViewController: NSViewController, QLPreviewingController {
  private let imageView = NSImageView()

  override func loadView() {
    let root = NSView(frame: NSRect(x: 0, y: 0, width: 800, height: 600))
    root.wantsLayer = true
    root.layer?.backgroundColor = NSColor.white.cgColor
    imageView.translatesAutoresizingMaskIntoConstraints = false
    imageView.imageScaling = .scaleProportionallyUpOrDown
    imageView.imageAlignment = .alignCenter
    root.addSubview(imageView)
    NSLayoutConstraint.activate([
      imageView.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 16),
      imageView.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -16),
      imageView.topAnchor.constraint(equalTo: root.topAnchor, constant: 16),
      imageView.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -16),
    ])
    view = root
  }

  func preparePreviewOfFile(at url: URL, completionHandler handler: @escaping (Error?) -> Void) {
    let fontsDir = PreviewViewController.resolveFontsDir()
    var buffer: UnsafeMutablePointer<UInt8>?
    var length = 0
    let status: Int32 = url.path.withCString { pathCString in
      if let fontsDir = fontsDir {
        return fontsDir.withCString { fontsCString in
          lwlabel_render_png(pathCString, fontsCString, 2000, &buffer, &length)
        }
      }
      return lwlabel_render_png(pathCString, nil, 2000, &buffer, &length)
    }
    guard status == 0, let rendered = buffer, length > 0 else {
      handler(
        NSError(
          domain: "cn.lwlabel.desktop.quicklook",
          code: Int(status),
          userInfo: [NSLocalizedDescriptionKey: "无法渲染该 LWLabel 文件（错误 \(status)）"]
        )
      )
      return
    }
    let data = Data(bytes: rendered, count: length)
    lwlabel_free_buffer(rendered, length)
    guard let image = NSImage(data: data) else {
      handler(
        NSError(
          domain: "cn.lwlabel.desktop.quicklook",
          code: -1,
          userInfo: [NSLocalizedDescriptionKey: "无法解析预览图像"]
        )
      )
      return
    }
    imageView.image = image
    handler(nil)
  }

  /// Locate the fonts bundled with the host LWLabel.app. When the extension is
  /// launched from a different layout, fall back to the system font database.
  private static func resolveFontsDir() -> String? {
    let contents = Bundle.main.bundleURL
      .deletingLastPathComponent()
      .deletingLastPathComponent()
    var candidates = [
      contents.appendingPathComponent("Resources/resources/fonts").path,
      contents.appendingPathComponent("Resources/fonts").path,
    ]
    if let resources = Bundle.main.resourceURL {
      candidates.append(resources.appendingPathComponent("fonts").path)
    }
    return candidates.first { FileManager.default.fileExists(atPath: $0) }
  }
}

// Prints a web page to PDF through the system WebKit (WKWebView's own print operation: Safari's engine and
// print path), with no dialog.   wkprint <url> <out.pdf> <landscape|portrait> <prep.js> [marginInches]
import Cocoa
import WebKit

let args = CommandLine.arguments
guard args.count >= 5 else { print("usage: wkprint <url> <out.pdf> <landscape|portrait> <prep.js> [marginIn]"); exit(2) }
let url = URL(string: args[1])!, out = URL(fileURLWithPath: args[2]), landscape = args[3] == "landscape"
let prep = try! String(contentsOfFile: args[4], encoding: .utf8)
let marginIn: Double? = args.count > 5 ? Double(args[5]) : nil

final class Runner: NSObject, WKNavigationDelegate {
  let window: NSWindow
  let web: WKWebView
  override init() {
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = .nonPersistent()
    cfg.userContentController.addUserScript(WKUserScript(source: "try{localStorage.setItem('objective4DisclaimerSeen','true')}catch(e){}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1440, height: 900), configuration: cfg)
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled], backing: .buffered, defer: false)
    super.init()
    window.contentView = web
    web.navigationDelegate = self
    window.orderBack(nil)
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    web.callAsyncJavaScript("return await " + prep.trimmingCharacters(in: .whitespacesAndNewlines), arguments: [:], in: nil, in: .page) { result in
      if case .success(let v) = result { print("webkit", landscape ? "landscape" : "portrait", v) } else { print("prep failed:", result) }
      self.printNow()
    }
  }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { print("load failed:", error); exit(1) }
  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { print("load failed:", error); exit(1) }
  func printNow() {
    let info = NSPrintInfo(dictionary: [:])
    info.paperSize = landscape ? NSSize(width: 792, height: 612) : NSSize(width: 612, height: 792)
    info.orientation = landscape ? .landscape : .portrait
    if let m = marginIn { info.topMargin = m * 72; info.bottomMargin = m * 72; info.leftMargin = m * 72; info.rightMargin = m * 72 }
    info.horizontalPagination = .fit
    info.verticalPagination = .automatic
    info.isHorizontallyCentered = false
    info.isVerticallyCentered = false
    info.jobDisposition = .save
    info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = out
    print("margins pt (top, left, bottom, right):", info.topMargin, info.leftMargin, info.bottomMargin, info.rightMargin)
    let op = web.printOperation(with: info)
    op.showsPrintPanel = false
    op.showsProgressPanel = false
    op.view?.frame = NSRect(origin: .zero, size: info.paperSize)
    op.runModal(for: window, delegate: self, didRun: #selector(done(_:success:contextInfo:)), contextInfo: nil)
  }
  @objc func done(_ op: NSPrintOperation, success: Bool, contextInfo: UnsafeMutableRawPointer?) {
    print(success ? "printed" : "print failed")
    exit(success ? 0 : 1)
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let r = Runner()
r.web.load(URLRequest(url: url))
DispatchQueue.main.asyncAfter(deadline: .now() + 150) { print("timed out"); exit(3) }
app.run()

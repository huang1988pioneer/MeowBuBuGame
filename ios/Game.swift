import SwiftUI
import WebKit

struct GameView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.scrollView.isScrollEnabled = false
        view.load(URLRequest(url: URL(string: "https://meow-bu-bu-game.vercel.app/")!))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

@main
struct MeowBuBu: App {
    var body: some Scene {
        WindowGroup {
            GameView().statusBarHidden(true)
        }
    }
}

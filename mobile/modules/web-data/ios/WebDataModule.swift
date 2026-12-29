import ExpoModulesCore
import WebKit

// Clears what the app's web views keep: cookies, local storage, IndexedDB, cache (WKWebsiteDataStore.default(),
// which react-native-webview uses), plus the app's shared cookie jar.
public class WebDataModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WebData")

    AsyncFunction("clearAll") { (promise: Promise) in
      let store = WKWebsiteDataStore.default()
      store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: Date.distantPast) {
        HTTPCookieStorage.shared.removeCookies(since: Date.distantPast)
        promise.resolve(true)
      }
    }.runOnQueue(.main)
  }
}

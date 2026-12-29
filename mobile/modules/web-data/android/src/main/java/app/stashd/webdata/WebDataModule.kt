package app.stashd.webdata

import android.webkit.CookieManager
import android.webkit.WebStorage
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Clears what the app's web views keep: all cookies and site storage (local storage, IndexedDB).
class WebDataModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WebData")

    AsyncFunction("clearAll") { promise: Promise ->
      val cookies = CookieManager.getInstance()
      cookies.removeAllCookies {
        cookies.flush()
        WebStorage.getInstance().deleteAllData()
        promise.resolve(true)
      }
    }.runOnQueue(Queues.MAIN)
  }
}

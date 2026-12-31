// Copied over the generated activity by the release workflow.
package io.github.thetahsinshahriar.binder

import android.content.Intent
import android.graphics.Color
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var webView: WebView? = null

  // Text from the share sheet, waiting for the page to collect it.
  @Volatile private var shared = ""

  // Status bar height in CSS pixels; the page draws underneath it.
  @Volatile private var top = 0f

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    // A recreated activity still carries the old intent, which was already handled.
    if (savedInstanceState == null) receive(intent)
    super.onCreate(savedInstanceState)
    // The page stays between the system bars, which show the window's own black or white.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById<View>(android.R.id.content)) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, 0, bars.right, bars.bottom)
      top = bars.top / resources.displayMetrics.density
      webView?.evaluateJavascript("dispatchEvent(new Event('binder-insets'))", null)
      WindowInsetsCompat.CONSUMED
    }
    // Black bars with light icons, whatever the phone's own theme.
    window.decorView.setBackgroundColor(Color.BLACK)
    if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    receive(intent)
    webView?.evaluateJavascript("dispatchEvent(new Event('binder-share'))", null)
  }

  private fun receive(intent: Intent?) {
    if (intent?.action == Intent.ACTION_SEND) shared = intent.getStringExtra(Intent.EXTRA_TEXT) ?: ""
  }

  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.addJavascriptInterface(Bridge(), "BinderAndroid")
  }

  inner class Bridge {
    @JavascriptInterface
    fun topInset(): Float = top

    @JavascriptInterface
    fun takeShared(): String = shared.also { shared = "" }

    /** Opens a saved PDF in whichever reader the phone has. */
    @JavascriptInterface
    fun open(path: String) = withUri(path) { uri ->
      Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/pdf")
    }

    @JavascriptInterface
    fun share(path: String) = withUri(path) { uri ->
      val send = Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
      Intent.createChooser(send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)
    }

    private fun withUri(path: String, intentFor: (Uri) -> Intent) {
      // The media store hands out a content:// address that other apps may read.
      MediaScannerConnection.scanFile(this@MainActivity, arrayOf(path), arrayOf("application/pdf")) { _, uri ->
        runOnUiThread {
          try {
            startActivity(intentFor(uri!!).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
          } catch (error: Exception) {
            Toast.makeText(this@MainActivity, "Could not open the PDF", Toast.LENGTH_SHORT).show()
          }
        }
      }
    }
  }
}

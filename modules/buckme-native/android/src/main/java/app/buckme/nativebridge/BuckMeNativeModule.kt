package app.buckme.nativebridge

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BuckMeNativeModule : Module() {
  private var lockEnabled = true
  private var cover: View? = null

  private fun ctx(): Context = requireNotNull(appContext.reactContext)

  private fun removeCover() {
    cover?.let { (it.parent as? ViewGroup)?.removeView(it) }
    cover = null
  }

  override fun definition() = ModuleDefinition {
    Name("BuckMeNative")

    /** Refresca widgets y avisos a partir del JSON local. */
    AsyncFunction("sync") {
      Sync.run(ctx())
    }

    AsyncFunction("notificationsAllowed") {
      val nm = ctx().getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled()
    }

    AsyncFunction("openSettings") { kind: String ->
      val i = when {
        kind == "notifications" && Build.VERSION.SDK_INT >= 26 ->
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx().packageName)
        kind == "notifications" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx().packageName))
        else -> Intent(Settings.ACTION_SECURITY_SETTINGS)
      }
      ctx().startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("setLockEnabled") { enabled: Boolean ->
      lockEnabled = enabled
      val a = appContext.currentActivity
      if (a != null) {
        // Sin miniatura de la app en la pantalla de "recientes".
        if (Build.VERSION.SDK_INT >= 33) a.setRecentsScreenshotEnabled(!enabled)
        else if (enabled) a.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else a.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
      if (!enabled) removeCover()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("uncover") {
      removeCover()
    }.runOnQueue(Queues.MAIN)

    // Tapa la ventana de forma nativa al salir, para que al volver no se vea
    // ni un fotograma de datos antes de que JavaScript pinte el bloqueo.
    OnActivityEntersBackground {
      val a = appContext.currentActivity
      if (lockEnabled && a != null) a.runOnUiThread {
        if (cover == null) {
          val v = View(a)
          v.setBackgroundColor(Color.parseColor("#060608"))
          v.elevation = 10000f
          (a.window.decorView as ViewGroup).addView(v, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
          cover = v
        }
      }
    }
  }
}

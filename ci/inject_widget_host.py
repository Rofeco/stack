"""Solo para la build de pruebas: añade una pantalla que aloja los dos widgets."""
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p).read()
s = s.replace('</application>', '<activity android:name="com.stackfinance.app.WidgetHostActivity" android:exported="true" />\n</application>')
open(p, 'w').write(s)
open('android/app/src/main/java/com/stackfinance/app/WidgetHostActivity.kt', 'w').write('''package com.stackfinance.app

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Bundle
import android.widget.LinearLayout
import android.widget.TextView

class WidgetHostActivity : Activity() {
  private lateinit var host: AppWidgetHost
  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    host = AppWidgetHost(this, 42)
    host.deleteHost()
    val m = AppWidgetManager.getInstance(this)
    val root = LinearLayout(this)
    root.orientation = LinearLayout.VERTICAL
    root.setPadding(40, 200, 40, 40)
    val d = resources.displayMetrics.density
    for ((cls, w) in listOf("SmallWidget" to 170, "MediumWidget" to 340)) {
      val id = host.allocateAppWidgetId()
      val ok = m.bindAppWidgetIdIfAllowed(id, ComponentName(packageName, "app.buckme.nativebridge." + cls))
      if (!ok) { root.addView(TextView(this).apply { text = "BIND FAILED " + cls }); continue }
      val v = host.createView(this, id, m.getAppWidgetInfo(id))
      root.addView(v, LinearLayout.LayoutParams((w * d).toInt(), (175 * d).toInt()))
    }
    setContentView(root)
  }
  override fun onStart() { super.onStart(); host.startListening() }
  override fun onStop() { host.stopListening(); super.onStop() }
}
''')

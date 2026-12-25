"""Solo para la build de pruebas: añade una pantalla que aloja widgets de Buck Me.

Extras del intent:
  specs = "S:1:1:1;M:2:1:0;S:0"   clase (S/M) : cuenta (0 = sin configurar) : nombre : importe
  reset = true                     empieza de cero (borra los widgets anteriores y sus ajustes)
Sin reset, vuelve a mostrar los widgets que ya había (para ver el efecto de configurarlos)."""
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
import app.buckme.nativebridge.WidgetConfig
import app.buckme.nativebridge.WidgetPrefs

class WidgetHostActivity : Activity() {
  private lateinit var host: AppWidgetHost
  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    host = AppWidgetHost(this, 42)
    val m = AppWidgetManager.getInstance(this)
    val sp = getSharedPreferences("hostids", MODE_PRIVATE)
    if (intent.getBooleanExtra("reset", false)) {
      host.deleteHost()
      val e = sp.edit().clear()
      val out = ArrayList<String>()
      for (spec in (intent.getStringExtra("specs") ?: "S:0").split(";")) {
        val f = spec.split(":")
        val cls = if (f[0] == "M") "MediumWidget" else "SmallWidget"
        val id = host.allocateAppWidgetId()
        if (!m.bindAppWidgetIdIfAllowed(id, ComponentName(packageName, "app.buckme.nativebridge." + cls))) { out.add("0:$cls"); continue }
        val acc = f.getOrNull(1)?.toLongOrNull() ?: 0L
        if (acc != 0L) WidgetPrefs.save(this, id, WidgetConfig(acc, f.getOrNull(2) != "0", f.getOrNull(3) != "0"))
        out.add("$id:$cls")
      }
      e.putString("ids", out.joinToString(",")).commit()
    }
    val d = resources.displayMetrics.density
    val root = LinearLayout(this)
    root.orientation = LinearLayout.VERTICAL
    root.setPadding(20, 160, 20, 20)
    var row: LinearLayout? = null
    val ids = (sp.getString("ids", "") ?: "").split(",").filter { it.isNotEmpty() }
    for (entry in ids) {
      val (idText, cls) = entry.split(":")
      val id = idText.toInt()
      if (id == 0) { root.addView(TextView(this).apply { text = "BIND FAILED " + cls }); continue }
      val v = host.createView(this, id, m.getAppWidgetInfo(id))
      if (cls == "MediumWidget") {
        root.addView(v, LinearLayout.LayoutParams((340 * d).toInt(), (150 * d).toInt()))
      } else {
        if (row == null || row.childCount == 2) { row = LinearLayout(this); root.addView(row) }
        row.addView(v, LinearLayout.LayoutParams((165 * d).toInt(), (150 * d).toInt()))
      }
    }
    root.addView(TextView(this).apply { text = "WID " + ids.joinToString(" ") { it.substringBefore(":") }; textSize = 10f })
    setContentView(root)
  }
  override fun onStart() { super.onStart(); host.startListening() }
  override fun onStop() { host.stopListening(); super.onStop() }
}
''')

package app.buckme.nativebridge

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CompoundButton
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView

/**
 * Configuración de UN widget: qué cuenta enseña, si pone su nombre y si enseña el importe.
 * Solo lista nombres de cuentas; nunca muestra saldos. Cada widget guarda lo suyo.
 */
class WidgetConfigActivity : Activity() {
  private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

  private fun text(t: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
    text = t; textSize = size; setTextColor(color); if (bold) setTypeface(typeface, Typeface.BOLD)
  }

  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
    setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    // Solo se configuran widgets de Buck Me que existan de verdad.
    val info = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID || info == null || info.provider.packageName != packageName) { finish(); return }

    val snap = Snapshot.load(this)
    val accounts = snap?.activeAccounts() ?: emptyList()
    val current = WidgetPrefs.get(this, widgetId)

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(22), dp(40), dp(22), dp(22))
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(Color.parseColor("#12081F"), Color.parseColor("#2A0F5E")))
    }
    root.addView(text("Configurar widget", 22f, Color.WHITE, true))
    root.addView(text("Elige la cuenta que quieres consultar desde este widget.", 14f, Color.parseColor("#CDBBFF")).apply { setPadding(0, dp(6), 0, dp(14)) })

    val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    val radios = ArrayList<Pair<RadioButton, Long>>()
    var chosen: Long = current?.accountId ?: accounts.firstOrNull()?.getLong("id") ?: -1L
    if (accounts.none { it.getLong("id") == chosen } && accounts.isNotEmpty()) chosen = accounts.first().getLong("id")
    for (a in accounts) {
      val id = a.getLong("id")
      val r = RadioButton(this).apply {
        text = a.getString("name"); textSize = 17f; setTextColor(Color.WHITE)
        isChecked = id == chosen
        setPadding(dp(6), dp(10), dp(6), dp(10))
        contentDescription = a.getString("name")
      }
      r.setOnClickListener { chosen = id; for ((o, _) in radios) o.isChecked = o === r }
      radios.add(r to id)
      list.addView(r)
    }
    if (accounts.isEmpty()) list.addView(text("Todavía no tienes cuentas activas. Crea una en Buck Me y vuelve a configurar el widget.", 15f, Color.parseColor("#FFD6A5")))
    root.addView(ScrollView(this).apply { addView(list); isFillViewport = false }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    fun switch(label: String, sub: String, on: Boolean): Switch {
      val s = Switch(this).apply { text = label; textSize = 16f; setTextColor(Color.WHITE); isChecked = on; setPadding(0, dp(12), 0, dp(2)) }
      root.addView(s)
      root.addView(text(sub, 12f, Color.parseColor("#B8A6E8")))
      return s
    }
    val name = switch("Mostrar el nombre de la cuenta", "Si lo desactivas, solo se ve el importe.", current?.showName ?: true)
    val amount = switch("Mostrar el importe", "Si lo desactivas, el importe se ve como ••••.", current?.showAmount ?: true)

    val buttons = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END; setPadding(0, dp(18), 0, 0) }
    val cancel = Button(this).apply { text = "Cancelar"; setOnClickListener { finish() } }
    val save = Button(this).apply {
      text = "Guardar"; isEnabled = accounts.isNotEmpty()
      setOnClickListener {
        WidgetPrefs.save(this@WidgetConfigActivity, widgetId, WidgetConfig(chosen, name.isChecked, amount.isChecked))
        Widgets.updateOne(this@WidgetConfigActivity, widgetId)
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        finish()
      }
    }
    buttons.addView(cancel)
    buttons.addView(save)
    root.addView(buttons)
    setContentView(root)
  }
}

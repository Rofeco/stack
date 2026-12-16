package app.buckme.nativebridge

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import kotlin.math.abs

object Widgets {
  private val SYMBOLS = mapOf("EUR" to "€", "USD" to "$", "GBP" to "£", "CHF" to "CHF", "MXN" to "MX$", "ARS" to "AR$", "COP" to "COL$")
  const val MASK = "••••"

  fun money(cents: Long, currency: String): String {
    val a = abs(cents)
    val whole = (a / 100).toString().reversed().chunked(3).joinToString(".").reversed()
    return (if (cents < 0) "-" else "") + whole + "," + (a % 100).toString().padStart(2, '0') + " " + (SYMBOLS[currency] ?: currency)
  }

  fun count(ctx: Context): Int {
    val m = AppWidgetManager.getInstance(ctx) ?: return 0
    return listOf(SmallWidget::class.java, MediumWidget::class.java).sumOf { m.getAppWidgetIds(ComponentName(ctx, it)).size }
  }

  private fun openApp(ctx: Context): PendingIntent? {
    val i = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    return PendingIntent.getActivity(ctx, 0, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun updateAll(ctx: Context, snap: Snapshot?) {
    val m = AppWidgetManager.getInstance(ctx) ?: return
    val today = Dates.today(System.currentTimeMillis())
    val show = snap != null && snap.settings.optBoolean("widget_show_amounts", false) && !snap.settings.optBoolean("hide_balances", false)
    val currency = snap?.settings?.optString("currency", "EUR") ?: "EUR"
    fun amount(v: () -> Long) = if (show) money(v(), currency) else MASK

    val small = m.getAppWidgetIds(ComponentName(ctx, SmallWidget::class.java))
    if (small.isNotEmpty()) {
      val v = RemoteViews(ctx.packageName, R.layout.buckme_widget_small)
      v.setTextViewText(R.id.buckme_available, amount { snap!!.available() })
      openApp(ctx)?.let { v.setOnClickPendingIntent(R.id.buckme_root, it) }
      m.updateAppWidget(small, v)
    }
    val medium = m.getAppWidgetIds(ComponentName(ctx, MediumWidget::class.java))
    if (medium.isNotEmpty()) {
      val v = RemoteViews(ctx.packageName, R.layout.buckme_widget_medium)
      v.setTextViewText(R.id.buckme_total, amount { snap!!.total() })
      v.setTextViewText(R.id.buckme_income, amount { snap!!.monthFlow("income", today) })
      v.setTextViewText(R.id.buckme_expense, amount { snap!!.monthFlow("expense", today) })
      val next = snap?.upcoming()?.firstOrNull()
      v.setTextViewText(R.id.buckme_next, if (next == null) "Sin pagos ni ingresos programados" else {
        val what = if (next.date < today) "Pendiente" else if (next.type == "income") "Próximo ingreso" else "Próximo pago"
        val signed = (if (next.type == "income") "+" else "-") + money(next.cents, currency)
        "$what · ${next.concept} · ${Dates.human(next.date, today)} · ${if (show) signed else MASK}"
      })
      openApp(ctx)?.let { v.setOnClickPendingIntent(R.id.buckme_root, it) }
      m.updateAppWidget(medium, v)
    }
  }
}

class SmallWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Sync.run(context)
}

class MediumWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Sync.run(context)
}

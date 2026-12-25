package app.buckme.nativebridge

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import kotlin.math.abs

/** Lo que el usuario eligió para UN widget. Solo ids y opciones: ningún importe. */
class WidgetConfig(val accountId: Long, val showName: Boolean, val showAmount: Boolean)

object WidgetPrefs {
  private const val PREFS = "buckme_widgets"
  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun get(ctx: Context, id: Int): WidgetConfig? {
    val p = prefs(ctx)
    if (!p.contains("a$id")) return null
    return WidgetConfig(p.getLong("a$id", 0), p.getBoolean("n$id", true), p.getBoolean("m$id", true))
  }

  fun save(ctx: Context, id: Int, c: WidgetConfig) {
    prefs(ctx).edit().putLong("a$id", c.accountId).putBoolean("n$id", c.showName).putBoolean("m$id", c.showAmount).commit()
  }

  fun remove(ctx: Context, ids: IntArray) {
    val e = prefs(ctx).edit()
    for (id in ids) e.remove("a$id").remove("n$id").remove("m$id")
    e.commit()
  }
}

object Widgets {
  private val SYMBOLS = mapOf("EUR" to "€", "USD" to "$", "GBP" to "£", "CHF" to "CHF", "MXN" to "MX$", "ARS" to "AR$", "COP" to "COL$")
  const val MASK = "••••"
  const val ACTION_CONFIGURE = "android.appwidget.action.APPWIDGET_CONFIGURE"

  fun money(cents: Long, currency: String): String {
    val a = abs(cents)
    val whole = (a / 100).toString().reversed().chunked(3).joinToString(".").reversed()
    return (if (cents < 0) "-" else "") + whole + "," + (a % 100).toString().padStart(2, '0') + " " + (SYMBOLS[currency] ?: currency)
  }

  private fun ids(ctx: Context, cls: Class<*>): IntArray =
    AppWidgetManager.getInstance(ctx)?.getAppWidgetIds(ComponentName(ctx, cls)) ?: IntArray(0)

  fun count(ctx: Context): Int = ids(ctx, SmallWidget::class.java).size + ids(ctx, MediumWidget::class.java).size

  private fun openApp(ctx: Context): PendingIntent? {
    val i = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    return PendingIntent.getActivity(ctx, 0, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Tocar un widget sin cuenta válida abre su configuración, no la app. */
  private fun openConfig(ctx: Context, id: Int): PendingIntent {
    val i = Intent(ACTION_CONFIGURE).setClassName(ctx.packageName, WidgetConfigActivity::class.java.name)
      .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).setData(Uri.parse("buckme-widget://$id"))
    return PendingIntent.getActivity(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun render(ctx: Context, id: Int, medium: Boolean, snap: Snapshot?, today: String): RemoteViews {
    val v = RemoteViews(ctx.packageName, if (medium) R.layout.buckme_widget_medium else R.layout.buckme_widget_small)
    val cfg = WidgetPrefs.get(ctx, id)
    val account = if (cfg != null && snap != null) snap.activeAccount(cfg.accountId) else null
    val details = intArrayOf(R.id.buckme_details)

    fun note(text: String) {
      v.setViewVisibility(R.id.buckme_note, View.VISIBLE)
      v.setTextViewText(R.id.buckme_note, text)
    }
    fun showDetails(on: Boolean) { for (d in details) if (medium) v.setViewVisibility(d, if (on) View.VISIBLE else View.GONE) }

    when {
      snap == null -> {
        v.setTextViewText(R.id.buckme_name, "Buck Me")
        v.setViewVisibility(R.id.buckme_amount, View.GONE)
        showDetails(false)
        note("Abre Buck Me para empezar")
        openApp(ctx)?.let { v.setOnClickPendingIntent(R.id.buckme_root, it) }
      }
      cfg == null -> {
        v.setTextViewText(R.id.buckme_name, "Buck Me")
        v.setViewVisibility(R.id.buckme_amount, View.GONE)
        showDetails(false)
        note("Toca para elegir una cuenta")
        v.setOnClickPendingIntent(R.id.buckme_root, openConfig(ctx, id))
      }
      account == null -> {
        // La cuenta se archivó o se eliminó: nunca se cambia a otra por su cuenta.
        v.setTextViewText(R.id.buckme_name, "Cuenta no disponible")
        v.setViewVisibility(R.id.buckme_amount, View.GONE)
        showDetails(false)
        note("Toca para elegir otra cuenta")
        v.setOnClickPendingIntent(R.id.buckme_root, openConfig(ctx, id))
      }
      else -> {
        val currency = snap.settings.optString("currency", "EUR")
        val aid = cfg.accountId
        val show = cfg.showAmount && !snap.settings.optBoolean("hide_balances", false)
        fun amount(c: Long) = if (show) money(c, currency) else MASK
        v.setViewVisibility(R.id.buckme_note, View.GONE)
        v.setViewVisibility(R.id.buckme_name, if (cfg.showName) View.VISIBLE else View.INVISIBLE)
        v.setTextViewText(R.id.buckme_name, account.getString("name"))
        v.setViewVisibility(R.id.buckme_amount, View.VISIBLE)
        v.setTextViewText(R.id.buckme_amount, amount(snap.accountBalance(aid)))
        if (medium) {
          showDetails(true)
          v.setTextViewText(R.id.buckme_income, amount(snap.accountMonthFlow(aid, "income", today)))
          v.setTextViewText(R.id.buckme_expense, amount(snap.accountMonthFlow(aid, "expense", today)))
          val next = snap.upcoming().firstOrNull { it.accountId == aid }
          v.setTextViewText(R.id.buckme_next, if (next == null) "Sin pagos ni ingresos programados" else {
            val what = if (next.date < today) "Pendiente" else if (next.type == "income") "Próximo ingreso" else "Próximo pago"
            val signed = (if (next.type == "income") "+" else "-") + money(next.cents, currency)
            "$what · ${next.concept} · ${Dates.human(next.date, today)} · ${if (show) signed else MASK}"
          })
        }
        openApp(ctx)?.let { v.setOnClickPendingIntent(R.id.buckme_root, it) }
      }
    }
    return v
  }

  fun updateAll(ctx: Context, snap: Snapshot?) {
    val m = AppWidgetManager.getInstance(ctx) ?: return
    val today = Dates.today(System.currentTimeMillis())
    for ((cls, medium) in listOf(SmallWidget::class.java to false, MediumWidget::class.java to true))
      for (id in ids(ctx, cls)) m.updateAppWidget(id, render(ctx, id, medium, snap, today))
  }

  /** Repinta solo un widget, justo al terminar su configuración. */
  fun updateOne(ctx: Context, id: Int) {
    val m = AppWidgetManager.getInstance(ctx) ?: return
    val medium = m.getAppWidgetInfo(id)?.provider?.className == MediumWidget::class.java.name
    m.updateAppWidget(id, render(ctx, id, medium, Snapshot.load(ctx), Dates.today(System.currentTimeMillis())))
  }
}

class SmallWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Sync.run(context)
  override fun onDeleted(context: Context, ids: IntArray) = WidgetPrefs.remove(context, ids)
}

class MediumWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = Sync.run(context)
  override fun onDeleted(context: Context, ids: IntArray) = WidgetPrefs.remove(context, ids)
}

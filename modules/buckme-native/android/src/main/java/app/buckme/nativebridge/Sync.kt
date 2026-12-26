package app.buckme.nativebridge

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/** Un aviso posible. `at` es el momento a partir del cual debe mostrarse. */
class Reminder(val key: String, val at: Long, val title: String, val text: String)

object Reminders {
  fun compute(s: Snapshot, now: Long): List<Reminder> {
    val st = s.settings
    fun on(k: String) = st.optBoolean(k, true)
    val lead = st.optInt("notif_lead_days", 1)
    val hour = st.optInt("notif_hour", 10)
    val today = Dates.today(now)
    val out = ArrayList<Reminder>()

    for (u in s.upcoming()) {
      if (u.date >= today) {
        val (type, title) = when {
          u.type == "income" -> "notif_income" to "Ingreso previsto"
          u.frequency == "once" -> "notif_payment" to "Pago próximo"
          else -> "notif_recurring" to "Gasto programado"
        }
        if (on(type)) {
          val at = Dates.at(Dates.addDays(u.date, -lead), hour)
          // El texto describe la fecha respecto al día en que se mostrará.
          out.add(Reminder("up:${u.id}:${u.date}", at, title, "${u.concept}: previsto para ${Dates.human(u.date, Dates.today(maxOf(at, now)))}."))
        }
      }
      if (on("notif_pending"))
        out.add(Reminder("pending:${u.id}:${u.date}", Dates.at(Dates.addDays(u.date, 1), hour), "Movimiento pendiente", "${u.concept} está sin confirmar. Ábrelo en Buck Me para confirmarlo u omitirlo."))
    }

    val month = today.substring(0, 7)
    for (b in s.budgets()) {
      val cat = b.getLong("category_id")
      val limit = b.getLong("limit_cents")
      val used = s.spent(cat, month)
      val name = s.categoryName(cat)
      if (used > limit) {
        if (on("notif_budget_over")) out.add(Reminder("over:$cat:$month", now, "Presupuesto superado", "Has superado el presupuesto de $name este mes."))
      } else if (used * 100 >= limit * 80) {
        if (on("notif_budget_warn")) out.add(Reminder("warn:$cat:$month", now, "Presupuesto casi agotado", "Ya has usado más del 80 % del presupuesto de $name."))
      }
    }

    if (on("notif_goals")) for (g in s.goals()) {
      val id = g.getLong("id")
      val target = g.getLong("target_cents")
      val name = g.getString("name")
      if (s.saved(id) >= target) out.add(Reminder("goal-done:$id:$target", now, "Objetivo conseguido", "Has completado «$name»."))
      else if (!g.isNull("deadline") && g.getString("deadline") >= today) {
        val d = g.getString("deadline")
        val at = Dates.at(Dates.addDays(d, -lead), hour)
        out.add(Reminder("goal-date:$id:$d", at, "Objetivo de ahorro", "La fecha límite de «$name» es ${Dates.human(d, Dates.today(maxOf(at, now)))}."))
      }
    }
    return out
  }
}

object Sync {
  private const val CHANNEL = "buckme_avisos"
  private const val PREFS = "buckme_avisos"
  private const val TAG = "BuckMe"

  /**
   * Punto único: refresca widgets, muestra los avisos que toquen, retira los que ya
   * no correspondan y programa la siguiente alarma. Es idempotente.
   */
  @Synchronized
  fun run(context: Context) {
    val ctx = context.applicationContext
    try {
      val snap = Snapshot.load(ctx)
      Widgets.updateAll(ctx, snap)
      val now = System.currentTimeMillis()
      val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val enabled = snap != null && snap.settings.optBoolean("notif_enabled", false)
      Log.i(TAG, "sync: datos=${snap != null} activados=$enabled")
      var next = Long.MAX_VALUE

      if (!enabled) {
        nm.cancelAll()
      } else {
        val all = Reminders.compute(snap!!, now)
        val keys = all.map { it.key }.toSet()
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        // Solo se guardan claves (tipo, id, fecha) de avisos ya mostrados: ningún dato financiero.
        val shown = HashSet(prefs.getStringSet("shown", emptySet()) ?: emptySet())
        if (Build.VERSION.SDK_INT >= 23)
          for (n in nm.activeNotifications) if (n.tag != null && n.tag !in keys) nm.cancel(n.tag, 1)
        val allowed = Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled()
        Log.i(TAG, "sync: avisos=${all.size} permitidos=$allowed ya_mostrados=${shown.size}")
        for (r in all) {
          if (r.key in shown) continue
          if (r.at <= now) {
            if (allowed) {
              post(ctx, nm, r)
              shown.add(r.key)
              // Si ya se avisa de que se ha superado, no tiene sentido avisar luego del 80 %.
              if (r.key.startsWith("over:")) shown.add("warn:" + r.key.removePrefix("over:"))
            }
          } else next = minOf(next, r.at)
        }
        if (shown.size > 2000) shown.retainAll(keys)
        prefs.edit().putStringSet("shown", shown).commit()
      }

      if (enabled || Widgets.count(ctx) > 0)
        next = minOf(next, Dates.at(Dates.addDays(Dates.today(now), 1), 0) + 60_000)
      schedule(ctx, next)
    } catch (e: Exception) {
      Log.e(TAG, "sync", e)
    }
  }

  private fun schedule(ctx: Context, at: Long) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = PendingIntent.getBroadcast(ctx, 7, Intent(ctx, SyncReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    am.cancel(pi)
    if (at == Long.MAX_VALUE) return
    // Alarma inexacta: no necesita permiso de alarmas exactas.
    if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    else am.set(AlarmManager.RTC_WAKEUP, at, pi)
  }

  @Suppress("DEPRECATION")
  private fun builder(ctx: Context) =
    if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(ctx, CHANNEL) else android.app.Notification.Builder(ctx)

  private fun post(ctx: Context, nm: NotificationManager, r: Reminder) {
    if (Build.VERSION.SDK_INT >= 26) {
      val ch = NotificationChannel(CHANNEL, "Avisos de Buck Me", NotificationManager.IMPORTANCE_DEFAULT)
      ch.lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
      nm.createNotificationChannel(ch)
    }
    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
      PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    val public = builder(ctx)
      .setSmallIcon(R.drawable.buckme_notification)
      .setContentTitle("Buck Me")
      .setContentText("Tienes un aviso nuevo")
      .build()
    val n = builder(ctx)
      .setSmallIcon(R.drawable.buckme_notification)
      .setColor(0xFF5E03F4.toInt())
      .setContentTitle(r.title)
      .setContentText(r.text)
      .setStyle(android.app.Notification.BigTextStyle().bigText(r.text))
      .setVisibility(android.app.Notification.VISIBILITY_PRIVATE)
      .setPublicVersion(public)
      .setContentIntent(open)
      .setAutoCancel(true)
      .build()
    nm.notify(r.key, 1, n)
  }
}

class SyncReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val pending = goAsync()
    Thread {
      try {
        Sync.run(context)
      } finally {
        pending.finish()
      }
    }.start()
  }
}

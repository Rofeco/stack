package app.buckme.nativebridge

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/** Fechas "YYYY-MM-DD" con las mismas reglas que src/domain/dates.ts. */
object Dates {
  val MADRID: TimeZone = TimeZone.getTimeZone("Europe/Madrid")
  private val UTC: TimeZone = TimeZone.getTimeZone("UTC")

  private fun fmt(c: Calendar) =
    String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))

  private fun utc(iso: String): Calendar = Calendar.getInstance(UTC).apply {
    clear()
    set(iso.substring(0, 4).toInt(), iso.substring(5, 7).toInt() - 1, iso.substring(8, 10).toInt())
  }

  fun today(now: Long): String = fmt(Calendar.getInstance(MADRID).apply { timeInMillis = now })

  fun addDays(iso: String, n: Int): String = fmt(utc(iso).apply { add(Calendar.DAY_OF_MONTH, n) })

  /** Calendar.add(MONTH) recorta al último día del mes, igual que addMonths en TS. */
  fun addMonths(iso: String, n: Int): String = fmt(utc(iso).apply { add(Calendar.MONTH, n) })

  fun at(iso: String, hour: Int): Long = Calendar.getInstance(MADRID).apply {
    clear()
    set(iso.substring(0, 4).toInt(), iso.substring(5, 7).toInt() - 1, iso.substring(8, 10).toInt(), hour, 0)
  }.timeInMillis

  fun occurrence(start: String, freq: String, n: Int): String? = when (freq) {
    "once" -> if (n == 0) start else null
    "daily" -> addDays(start, n)
    "weekly" -> addDays(start, 7 * n)
    "monthly" -> addMonths(start, n)
    "yearly" -> addMonths(start, 12 * n)
    else -> null
  }

  fun human(iso: String, today: String): String = when (iso) {
    today -> "hoy"
    addDays(today, 1) -> "mañana"
    addDays(today, -1) -> "ayer"
    else -> "el ${iso.substring(8, 10)}/${iso.substring(5, 7)}"
  }
}

fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }

class Upcoming(val id: Long, val concept: String, val type: String, val frequency: String, val cents: Long, val date: String, val accountId: Long = 0)

/** Lectura (solo lectura) del mismo stack-data.json que usa la app. */
class Snapshot(val data: JSONObject) {
  val settings: JSONObject = data.optJSONObject("settings") ?: JSONObject()
  private fun rows(key: String) = data.getJSONArray(key).objects()

  fun total(): Long {
    var t = rows("accounts").sumOf { it.getLong("initial_cents") }
    for (x in rows("transactions")) when (x.getString("type")) {
      "income" -> t += x.getLong("amount_cents")
      "expense" -> t -= x.getLong("amount_cents")
    }
    return t
  }

  /** Saldo de una cuenta, con las mismas reglas que accountBalances en TypeScript. */
  fun accountBalance(id: Long): Long {
    var t = rows("accounts").firstOrNull { it.getLong("id") == id }?.getLong("initial_cents") ?: 0L
    for (x in rows("transactions")) {
      val a = x.getLong("amount_cents")
      when (x.getString("type")) {
        "income" -> if (x.getLong("account_id") == id) t += a
        "expense" -> if (x.getLong("account_id") == id) t -= a
        else -> {
          if (x.getLong("account_id") == id) t -= a
          if (!x.isNull("to_account_id") && x.getLong("to_account_id") == id) t += a
        }
      }
    }
    return t
  }

  /** Ingresos o gastos del mes en una cuenta (las transferencias no cuentan). */
  fun accountMonthFlow(id: Long, type: String, today: String): Long = rows("transactions")
    .filter { it.getString("type") == type && it.getLong("account_id") == id && it.getString("date").startsWith(today.substring(0, 7)) && it.getString("date") <= today }
    .sumOf { it.getLong("amount_cents") }

  /** Cuentas no archivadas, en el mismo orden que se ven en la app. */
  fun activeAccounts(): List<JSONObject> {
    val all = rows("accounts")
    val withPos = all.mapIndexed { i, a -> a to a.optInt("position", i) }
    val active = withPos.filter { it.first.optInt("archived", 0) == 0 }
    val byCustom = compareBy<Pair<JSONObject, Int>>({ it.second }, { it.first.getLong("id") })
    val sorted = when (settings.optString("accounts_sort", "custom")) {
      "balance_desc" -> active.sortedWith(compareByDescending<Pair<JSONObject, Int>> { accountBalance(it.first.getLong("id")) }.then(byCustom))
      "balance_asc" -> active.sortedWith(compareBy<Pair<JSONObject, Int>> { accountBalance(it.first.getLong("id")) }.then(byCustom))
      else -> active.sortedWith(byCustom)
    }
    return sorted.map { it.first }
  }

  fun activeAccount(id: Long): JSONObject? = rows("accounts").firstOrNull { it.getLong("id") == id && it.optInt("archived", 0) == 0 }

  fun available(): Long = total() - rows("contributions").sumOf { it.getLong("amount_cents") }

  fun monthFlow(type: String, today: String): Long = rows("transactions")
    .filter { it.getString("type") == type && it.getString("date").startsWith(today.substring(0, 7)) && it.getString("date") <= today }
    .sumOf { it.getLong("amount_cents") }

  fun upcoming(): List<Upcoming> {
    val done = HashSet<String>()
    for (t in rows("transactions"))
      if (!t.isNull("scheduled_id") && !t.isNull("occurrence_date")) done.add("${t.getLong("scheduled_id")}|${t.getString("occurrence_date")}")
    val out = ArrayList<Upcoming>()
    for (s in rows("scheduled")) {
      if (s.getInt("active") != 1) continue
      var n = s.getInt("next_index")
      while (true) {
        val d = Dates.occurrence(s.getString("start_date"), s.getString("frequency"), n) ?: break
        if (!done.contains("${s.getLong("id")}|$d")) {
          out.add(Upcoming(s.getLong("id"), s.getString("concept"), s.getString("type"), s.getString("frequency"), s.getLong("amount_cents"), d, s.optLong("account_id", 0)))
          break
        }
        n++
      }
    }
    return out.sortedWith(compareBy({ it.date }, { it.id }))
  }

  fun budgets(): List<JSONObject> = rows("budgets")
  fun goals(): List<JSONObject> = rows("goals")
  fun saved(goalId: Long): Long = rows("contributions").filter { it.getLong("goal_id") == goalId }.sumOf { it.getLong("amount_cents") }
  fun spent(categoryId: Long, month: String): Long = rows("transactions")
    .filter { it.getString("type") == "expense" && !it.isNull("category_id") && it.getLong("category_id") == categoryId && it.getString("date").startsWith(month) }
    .sumOf { it.getLong("amount_cents") }
  fun categoryName(id: Long): String = rows("categories").firstOrNull { it.getLong("id") == id }?.getString("name") ?: ""

  companion object {
    private fun checksum(text: String): String {
      var h = 0x811c9dc5.toInt()
      for (c in text) {
        h = h xor c.code
        h *= 0x01000193
      }
      return Integer.toHexString(h)
    }

    /** La versión válida más reciente entre principal, temporal y anterior, como hace la app. */
    fun load(ctx: Context): Snapshot? {
      var best: Snapshot? = null
      var bestSeq = -1L
      for (name in listOf("stack-data.json", "stack-data.tmp.json", "stack-data.bak.json")) {
        try {
          val f = File(ctx.filesDir, name)
          if (!f.exists()) continue
          val raw = f.readText()
          val env = JSONObject(raw)
          if (env.getString("format") != "stack-data") continue
          val at = raw.indexOf("\"data\":")
          if (at < 0 || checksum(raw.substring(at + 7, raw.length - 1)) != env.getString("checksum")) continue
          val seq = env.getLong("seq")
          if (seq > bestSeq) {
            bestSeq = seq
            best = Snapshot(env.getJSONObject("data"))
          }
        } catch (_: Exception) {
        }
      }
      return best
    }
  }
}

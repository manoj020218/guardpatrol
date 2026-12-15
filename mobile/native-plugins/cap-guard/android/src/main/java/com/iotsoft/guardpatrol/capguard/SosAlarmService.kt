package com.iotsoft.guardpatrol.capguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Supervisor SOS alarm (spec E1, E4) — the Nurse Call alarm service idea, but over the internet:
 * one long-poll to /sos/wait that the server answers the moment an SOS arrives (else after 25 s),
 * so it costs a few bytes a minute on 4G instead of polling. On an SOS: alarm sound on the ALARM
 * stream (rings on silent), vibration, full-screen notification. Stops when someone acknowledges
 * (on any phone or the web) or on Silence. Survives app close (foreground service) and reboot.
 */
class SosAlarmService : Service() {
    companion object {
        const val TAG = "JgpSos"
        const val PREFS = "jgp_sos_watch"
        const val ACTION_STOP = "com.iotsoft.guardpatrol.SOS_STOP"
        const val ACTION_SILENCE = "com.iotsoft.guardpatrol.SOS_SILENCE"
        const val EXTRA_SOS = "jgp_sos"
        const val CH_WATCH = "jgp-sos-watch"
        const val CH_ALARM = "jgp-sos-alarm"
        const val ID_WATCH = 7101
        const val ID_ALARM = 7102
        @Volatile var running = false
        @Volatile var lastOkAt = 0L

        fun start(ctx: Context, baseUrl: String, token: String) {
            ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("base", baseUrl).putString("token", token).putBoolean("on", true).apply()
            val i = Intent(ctx, SosAlarmService::class.java)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        fun stop(ctx: Context) {
            ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().clear().apply()
            ctx.startService(Intent(ctx, SosAlarmService::class.java).setAction(ACTION_STOP))
        }

        fun isOn(ctx: Context) = ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("on", false)
    }

    private lateinit var thread: HandlerThread
    private lateinit var worker: Handler
    private val main = Handler(Looper.getMainLooper())
    private lateinit var nm: NotificationManager
    private var player: MediaPlayer? = null
    private var savedVolume = -1
    @Volatile private var stopping = false
    private var etag: String? = null
    private val silenced = mutableSetOf<String>()
    private var ringingIds = setOf<String>()
    private var failures = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(NotificationChannel(CH_WATCH, "SOS watch", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
            nm.createNotificationChannel(NotificationChannel(CH_ALARM, "SOS alarm", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null) // the service plays the alarm itself, on the alarm stream
                enableVibration(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setBypassDnd(true)
            })
        }
        thread = HandlerThread("jgp-sos").also { it.start() }
        worker = Handler(thread.looper)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> { shutdown(); return START_NOT_STICKY }
            ACTION_SILENCE -> { worker.post { silenced.addAll(ringingIds); stopAlarm() }; return START_STICKY }
        }
        val watch = watchNotification("SOS alarm is on")
        if (Build.VERSION.SDK_INT >= 34) startForeground(ID_WATCH, watch, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(ID_WATCH, watch)
        if (!running) {
            running = true
            stopping = false
            worker.post { loop() }
        }
        KeepAlive.scheduleChecks(this)
        return START_STICKY
    }

    /** App swiped away from recents: some phones kill the service with it, so ask to be started again. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        if (isOn(this)) KeepAlive.restartSoon(this)
        super.onTaskRemoved(rootIntent)
    }

    private fun prefs() = getSharedPreferences(PREFS, MODE_PRIVATE)

    /** One request at a time; the server holds it open until something changes. */
    private fun loop() {
        while (!stopping) {
            val base = prefs().getString("base", null)
            val token = prefs().getString("token", null)
            if (base == null || token == null) { main.post { shutdown() }; return }
            try {
                val q = if (etag != null) "?etag=" + URLEncoder.encode(etag, "UTF-8") else ""
                val c = (URL("$base/sos/wait$q").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000
                    readTimeout = 45_000
                    setRequestProperty("X-Watch-Token", token)
                    setRequestProperty("Accept", "application/json")
                }
                val code = c.responseCode
                if (code == 401) {
                    Log.w(TAG, "watch key refused — alarm off")
                    nm.notify(ID_ALARM, simple("SOS alarm is off", "Open Guard Patrol and log in again to turn it on."))
                    main.post { prefs().edit().clear().apply(); shutdown() }
                    return
                }
                if (code != 200) throw RuntimeException("HTTP $code")
                val body = c.inputStream.bufferedReader().use { it.readText() }
                c.disconnect()
                handle(JSONObject(body))
                if (failures > 0) nm.notify(ID_WATCH, watchNotification("SOS alarm is on"))
                failures = 0
                lastOkAt = System.currentTimeMillis()
            } catch (e: Exception) {
                if (stopping) return
                failures++
                Log.w(TAG, "wait failed ($failures): ${e.message}")
                if (failures == 3) nm.notify(ID_WATCH, watchNotification("No internet — SOS alarm cannot reach the server"))
                // Short wake lock only while backing off, so a retry is not frozen by deep sleep.
                val pm = getSystemService(POWER_SERVICE) as PowerManager
                val wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jgp:sos-retry")
                wl.acquire(35_000)
                try { Thread.sleep(minOf(30_000L, 2_000L * failures)) } catch (_: InterruptedException) { return } finally { if (wl.isHeld) wl.release() }
            }
        }
    }

    private fun handle(r: JSONObject) {
        etag = r.optString("etag", null)
        val arr = r.optJSONArray("alarms")
        val ids = mutableSetOf<String>()
        var first: JSONObject? = null
        if (arr != null) for (i in 0 until arr.length()) {
            val a = arr.getJSONObject(i)
            ids.add(a.getString("id"))
            if (first == null && a.getString("id") !in silenced) first = a
        }
        silenced.retainAll(ids) // forget silenced SOS once they are acknowledged
        val ring = ids - silenced
        if (ring.isEmpty()) { ringingIds = emptySet(); stopAlarm(); return }
        val isNew = (ring - ringingIds).isNotEmpty()
        ringingIds = ring
        val a = first ?: return
        val more = if (ring.size > 1) " (+${ring.size - 1} more)" else ""
        val esc = if (a.optInt("level") >= 1) " · escalated" else ""
        val safe = if (a.optBoolean("guardSafe")) " · guard says safe" else ""
        nm.notify(ID_ALARM, alarmNotification("SOS — ${a.optString("guardName")}$more", "${a.optString("siteName")}$esc$safe"))
        if (isNew || player == null) startAlarm()
    }

    private fun launchIntent(): PendingIntent {
        val open = (packageManager.getLaunchIntentForPackage(packageName) ?: Intent()).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            putExtra(EXTRA_SOS, true)
        }
        return PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun alarmNotification(title: String, text: String): Notification {
        val silence = PendingIntent.getService(this, 2, Intent(this, SosAlarmService::class.java).setAction(ACTION_SILENCE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CH_ALARM)
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setColor(0xFFDC2626.toInt())
            .setContentIntent(launchIntent())
            .setFullScreenIntent(launchIntent(), true)
            .addAction(0, "Open", launchIntent())
            .addAction(0, "Silence", silence)
            .build()
    }

    private fun simple(title: String, text: String) = NotificationCompat.Builder(this, CH_ALARM)
        .setSmallIcon(android.R.drawable.stat_sys_warning).setContentTitle(title).setContentText(text).setContentIntent(launchIntent()).setAutoCancel(true).build()

    private fun watchNotification(text: String) = NotificationCompat.Builder(this, CH_WATCH)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle("Guard Patrol")
        .setContentText(text)
        .setOngoing(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setContentIntent(launchIntent())
        .build()

    private fun startAlarm() = main.post {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jgp:sos-ring").acquire(10_000)
        if (player == null) {
            try {
                val am = getSystemService(AUDIO_SERVICE) as AudioManager
                if (savedVolume < 0) savedVolume = am.getStreamVolume(AudioManager.STREAM_ALARM)
                am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0)
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                player = MediaPlayer().apply {
                    setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    setDataSource(this@SosAlarmService, uri)
                    isLooping = true
                    prepare()
                    start()
                }
            } catch (e: Exception) { Log.w(TAG, "alarm sound failed: ${e.message}") }
        }
        val v = getSystemService(VIBRATOR_SERVICE) as Vibrator
        val pattern = longArrayOf(0, 800, 400, 800, 400)
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(pattern, 0)) else @Suppress("DEPRECATION") v.vibrate(pattern, 0)
    }

    private fun stopAlarm() = main.post {
        player?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        player = null
        if (savedVolume >= 0) {
            try { (getSystemService(AUDIO_SERVICE) as AudioManager).setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0) } catch (_: Exception) {}
            savedVolume = -1
        }
        (getSystemService(VIBRATOR_SERVICE) as Vibrator).cancel()
        if (ringingIds.isEmpty()) nm.cancel(ID_ALARM)
    }

    private fun shutdown() {
        stopping = true
        KeepAlive.cancelChecksIfIdle(this)
        running = false
        ringingIds = emptySet()
        stopAlarm()
        nm.cancel(ID_ALARM)
        thread.quitSafely()
        thread.interrupt()
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        stopSelf()
    }

    override fun onDestroy() {
        stopping = true
        running = false
        super.onDestroy()
    }
}

/** E4: turn the SOS alarm / duty watch back on after a reboot or app update when they were on. */
class SosBootReceiver : android.content.BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (SosAlarmService.isOn(ctx)) {
            val p = ctx.getSharedPreferences(SosAlarmService.PREFS, Context.MODE_PRIVATE)
            val b = p.getString("base", null); val t = p.getString("token", null)
            if (b != null && t != null) KeepAlive.tryStart(ctx) { SosAlarmService.start(ctx, b, t) }
        }
        // Guard still on duty after a restart: the watch comes back, so the supervisor sees "back online".
        if (DutyWatchService.isOn(ctx)) {
            val p = ctx.getSharedPreferences(DutyWatchService.PREFS, Context.MODE_PRIVATE)
            val b = p.getString("base", null); val t = p.getString("token", null)
            if (b != null && t != null) KeepAlive.tryStart(ctx) { DutyWatchService.start(ctx, b, t) }
        }
        KeepAlive.cancelChecksIfIdle(ctx)
    }
}

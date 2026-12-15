package com.iotsoft.guardpatrol.capguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.media.VolumeProviderCompat
import java.util.UUID
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Guard phone while on duty:
 *  - wake-up alarm: the server says "ring" when a round is due / no checkpoint scanned for N minutes, or the
 *    supervisor pressed "Wake guard" → alarm sound on the ALARM stream at full volume (rings on silent),
 *    vibration, full-screen notification with "I'm awake". Stops on a scan or "I'm awake".
 *  - phone-off watch: every request tells the server the phone is alive; on power-off it sends a last
 *    "switching off" message so the supervisor knows at once.
 * Same long-poll design as the supervisor SOS alarm (one waiting request, ≤ 50 s).
 */
class DutyWatchService : Service() {
    companion object {
        const val TAG = "JgpDuty"
        const val PREFS = "jgp_duty_watch"
        const val ACTION_STOP = "com.iotsoft.guardpatrol.DUTY_STOP"
        const val ACTION_AWAKE = "com.iotsoft.guardpatrol.DUTY_AWAKE"
        const val CH_WATCH = "jgp-duty-watch"
        const val CH_ALARM = "jgp-duty-alarm"
        const val ID_WATCH = 7201
        const val ID_ALARM = 7202
        const val ID_SOS = 7203
        @Volatile var running = false

        fun start(ctx: Context, baseUrl: String, token: String) {
            ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("base", baseUrl).putString("token", token).putBoolean("on", true).apply()
            val i = Intent(ctx, DutyWatchService::class.java)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        fun stop(ctx: Context) {
            ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().clear().apply()
            ctx.startService(Intent(ctx, DutyWatchService::class.java).setAction(ACTION_STOP))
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
    private var ringingId: String? = null
    private var failures = 0
    private var session: MediaSessionCompat? = null
    @Volatile private var sosSending = false

    /** Android is shutting the phone down: a last message, a few seconds at most. */
    private val shutdownReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            val t = Thread { post("/duty-watch/shutdown", 2500) }
            t.start()
            try { t.join(3000) } catch (_: InterruptedException) {}
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(NotificationChannel(CH_WATCH, "On duty", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
            nm.createNotificationChannel(NotificationChannel(CH_ALARM, "Wake-up alarm", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null)
                enableVibration(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setBypassDnd(true)
            })
        }
        thread = HandlerThread("jgp-duty").also { it.start() }
        worker = Handler(thread.looper)
        val f = IntentFilter(Intent.ACTION_SHUTDOWN).apply { addAction("android.intent.action.QUICKBOOT_POWEROFF") }
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(shutdownReceiver, f, RECEIVER_EXPORTED) else registerReceiver(shutdownReceiver, f)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> { shutdown(); return START_NOT_STICKY }
            ACTION_AWAKE -> { stopAlarm(); worker.post { post("/duty-watch/awake", 10_000) }; return START_STICKY }
        }
        val n = watchNotification("On duty — wake-up alarm is on · SOS: press Volume Up 3 times")
        if (Build.VERSION.SDK_INT >= 34) startForeground(ID_WATCH, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(ID_WATCH, n)
        if (!running) { running = true; stopping = false; worker.post { loop() } }
        startVolumeSos()
        KeepAlive.scheduleChecks(this)
        return START_STICKY
    }

    /** App swiped away from recents: some phones kill the service with it, so ask to be started again. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        if (isOn(this)) KeepAlive.restartSoon(this)
        super.onTaskRemoved(rootIntent)
    }

    private fun prefs() = getSharedPreferences(PREFS, MODE_PRIVATE)

    private fun post(path: String, timeoutMs: Int) {
        val base = prefs().getString("base", null) ?: return
        val token = prefs().getString("token", null) ?: return
        try {
            val c = (URL("$base$path").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"; connectTimeout = timeoutMs; readTimeout = timeoutMs; doOutput = true
                setRequestProperty("X-Watch-Token", token); setRequestProperty("Content-Type", "application/json")
            }
            c.outputStream.use { it.write("{}".toByteArray()) }
            c.responseCode
            c.disconnect()
        } catch (e: Exception) { Log.w(TAG, "$path failed: ${e.message}") }
    }

    private fun loop() {
        while (!stopping) {
            val base = prefs().getString("base", null)
            val token = prefs().getString("token", null)
            if (base == null || token == null) { main.post { shutdown() }; return }
            try {
                val q = "?wait=50" + if (etag != null) "&etag=" + URLEncoder.encode(etag, "UTF-8") else ""
                val c = (URL("$base/duty-watch/wait$q").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000; readTimeout = 70_000
                    setRequestProperty("X-Watch-Token", token); setRequestProperty("Accept", "application/json")
                }
                val code = c.responseCode
                if (code == 401) { main.post { prefs().edit().clear().apply(); shutdown() }; return }
                if (code != 200) throw RuntimeException("HTTP $code")
                val r = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                c.disconnect()
                if (!r.optBoolean("onDuty", true)) { main.post { prefs().edit().clear().apply(); shutdown() }; return }
                etag = r.optString("etag", null)
                val ring = r.optJSONObject("ring")
                if (ring == null) { ringingId = null; stopAlarm() } else {
                    val rid = ring.optString("id")
                    nm.notify(ID_ALARM, alarmNotification(if (ring.optString("reason") == "supervisor") "Supervisor is calling you" else "Wake up — round pending", ring.optString("text")))
                    if (rid != ringingId) { ringingId = rid; startAlarm() }
                }
                if (failures >= 3) nm.notify(ID_WATCH, watchNotification("On duty — wake-up alarm is on · SOS: press Volume Up 3 times"))
                failures = 0
            } catch (e: Exception) {
                if (stopping) return
                failures++
                if (failures == 3) nm.notify(ID_WATCH, watchNotification("No internet — supervisor will see your phone as unreachable"))
                val wl = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jgp:duty-retry")
                wl.acquire(35_000)
                try { Thread.sleep(minOf(30_000L, 3_000L * failures)) } catch (_: InterruptedException) { return } finally { if (wl.isHeld) wl.release() }
            }
        }
    }

    /* ───────── Volume Up x3 → SOS (app closed / screen locked) ───────── */

    /**
     * A media session with "remote" volume gets the volume keys when no other app is playing sound, also with the
     * screen locked. Each press still changes the phone volume as usual (we pass it on); three Volume Up presses
     * within 1.5 s send an SOS straight from here. While another app plays music, the keys go to that app instead.
     */
    private fun startVolumeSos() {
        if (session != null) return
        try {
            val am = getSystemService(AUDIO_SERVICE) as AudioManager
            val provider = object : VolumeProviderCompat(VOLUME_CONTROL_RELATIVE, 100, 50) {
                override fun onAdjustVolume(direction: Int) {
                    if (direction == 0) return
                    val stream = if (am.isMusicActive) AudioManager.STREAM_MUSIC else AudioManager.STREAM_RING
                    try { am.adjustStreamVolume(stream, if (direction > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI) } catch (_: Exception) {}
                    if (direction > 0 && !VolumePresses.appVisible && VolumePresses.service.press()) sendVolumeSos()
                }
            }
            session = MediaSessionCompat(this, "jgp-volume-sos").apply {
                setPlaybackToRemote(provider)
                setPlaybackState(PlaybackStateCompat.Builder().setState(PlaybackStateCompat.STATE_PLAYING, 0, 0f).build())
                isActive = true
            }
        } catch (e: Exception) { Log.w(TAG, "volume SOS off: ${e.message}") }
    }

    private fun stopVolumeSos() {
        try { session?.isActive = false; session?.release() } catch (_: Exception) {}
        session = null
    }

    /** Send at once; no internet → keep trying every 5 s for 2 min. Same clientId on every try (no double SOS). */
    private fun sendVolumeSos() {
        if (sosSending) return
        sosSending = true
        val clientId = "vol-" + UUID.randomUUID().toString()
        (getSystemService(VIBRATOR_SERVICE) as Vibrator).let { v ->
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 400, 150, 400, 150, 400), -1)) else @Suppress("DEPRECATION") v.vibrate(1200)
        }
        nm.notify(ID_SOS, sosNotification("Sending SOS…", "Volume Up pressed 3 times. Your supervisor is being alerted."))
        Thread {
            val until = SystemClock.elapsedRealtime() + 120_000
            var done = false
            while (!done && SystemClock.elapsedRealtime() < until) {
                val code = postJson("/duty-watch/sos", JSONObject().put("clientId", clientId).toString(), 10_000)
                when {
                    code in 200..299 -> { done = true; nm.notify(ID_SOS, sosNotification("SOS sent", "Your supervisor's phone is ringing. Open the app to call or send your location.")) }
                    code == 401 || code == 409 -> { done = true; nm.notify(ID_SOS, sosNotification("SOS not sent", "You are not on duty on this phone. Open the app and hold the SOS button.")) }
                    else -> {
                        nm.notify(ID_SOS, sosNotification("SOS not sent yet — no internet", "Trying again… Call your supervisor if you can."))
                        try { Thread.sleep(5_000) } catch (_: InterruptedException) { break }
                    }
                }
            }
            if (!done) nm.notify(ID_SOS, sosNotification("SOS could not be sent", "No internet for 2 minutes. Call your supervisor or emergency number now."))
            sosSending = false
        }.start()
    }

    private fun postJson(path: String, body: String, timeoutMs: Int): Int {
        val base = prefs().getString("base", null) ?: return 401
        val token = prefs().getString("token", null) ?: return 401
        return try {
            val c = (URL("$base$path").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"; connectTimeout = timeoutMs; readTimeout = timeoutMs; doOutput = true
                setRequestProperty("X-Watch-Token", token); setRequestProperty("Content-Type", "application/json")
            }
            c.outputStream.use { it.write(body.toByteArray()) }
            val code = c.responseCode
            c.disconnect()
            code
        } catch (e: Exception) { Log.w(TAG, "$path failed: ${e.message}"); -1 }
    }

    private fun sosNotification(title: String, text: String) = NotificationCompat.Builder(this, CH_ALARM)
        .setSmallIcon(android.R.drawable.ic_dialog_alert)
        .setContentTitle(title).setContentText(text)
        .setStyle(NotificationCompat.BigTextStyle().bigText(text))
        .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setColor(0xFFDC2626.toInt())
        .setContentIntent(openIntent()).setAutoCancel(true)
        .build()

    private fun openIntent(): PendingIntent {
        val i = (packageManager.getLaunchIntentForPackage(packageName) ?: Intent()).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT) }
        return PendingIntent.getActivity(this, 11, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun alarmNotification(title: String, text: String): Notification {
        val awake = PendingIntent.getService(this, 12, Intent(this, DutyWatchService::class.java).setAction(ACTION_AWAKE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CH_ALARM)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title).setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true).setColor(0xFFF59E0B.toInt())
            .setContentIntent(openIntent()).setFullScreenIntent(openIntent(), true)
            .addAction(0, "I'm awake", awake).addAction(0, "Open", openIntent())
            .build()
    }

    private fun watchNotification(text: String) = NotificationCompat.Builder(this, CH_WATCH)
        .setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Guard Patrol").setContentText(text)
        .setOngoing(true).setPriority(NotificationCompat.PRIORITY_LOW).setContentIntent(openIntent()).build()

    private fun startAlarm() = main.post {
        (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jgp:duty-ring").acquire(10_000)
        if (player == null) {
            try {
                val am = getSystemService(AUDIO_SERVICE) as AudioManager
                if (savedVolume < 0) savedVolume = am.getStreamVolume(AudioManager.STREAM_ALARM)
                am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0)
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                player = MediaPlayer().apply {
                    setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    setDataSource(this@DutyWatchService, uri); isLooping = true; prepare(); start()
                }
            } catch (e: Exception) { Log.w(TAG, "alarm sound failed: ${e.message}") }
        }
        val v = getSystemService(VIBRATOR_SERVICE) as Vibrator
        val pattern = longArrayOf(0, 1000, 500)
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(pattern, 0)) else @Suppress("DEPRECATION") v.vibrate(pattern, 0)
    }

    private fun stopAlarm() = main.post {
        player?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        player = null
        if (savedVolume >= 0) { try { (getSystemService(AUDIO_SERVICE) as AudioManager).setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0) } catch (_: Exception) {}; savedVolume = -1 }
        (getSystemService(VIBRATOR_SERVICE) as Vibrator).cancel()
        nm.cancel(ID_ALARM)
    }

    private fun shutdown() {
        stopping = true; running = false; ringingId = null
        KeepAlive.cancelChecksIfIdle(this)
        stopVolumeSos()
        stopAlarm()
        try { unregisterReceiver(shutdownReceiver) } catch (_: Exception) {}
        thread.quitSafely(); thread.interrupt()
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        stopSelf()
    }

    override fun onDestroy() { stopping = true; running = false; stopVolumeSos(); super.onDestroy() }
}

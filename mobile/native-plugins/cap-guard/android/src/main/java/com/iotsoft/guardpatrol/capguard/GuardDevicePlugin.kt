package com.iotsoft.guardpatrol.capguard

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.app.NotificationManager
import android.location.Location
import android.location.LocationManager
import androidx.activity.result.ActivityResult
import android.os.Build
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.time.Instant
import java.util.Locale
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech

@CapacitorPlugin(
    name = "GuardDevice",
    permissions = [
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION]),
        Permission(alias = "camera", strings = [Manifest.permission.CAMERA]),
        Permission(alias = "notifications", strings = ["android.permission.POST_NOTIFICATIONS"]),
    ],
)
class GuardDevicePlugin : Plugin() {
    override fun handleOnResume() { super.handleOnResume(); VolumePresses.appVisible = true }
    override fun handleOnPause() { super.handleOnPause(); VolumePresses.appVisible = false }
    override fun load() { super.load(); VolumePresses.appVisible = true }


    @PluginMethod
    fun getDevice(call: PluginCall) {
        val id = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "unknown-device"
        call.resolve(JSObject().apply {
            put("deviceUid", "and-$id")
            put("model", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            put("androidVersion", Build.VERSION.RELEASE)
        })
    }

    /** Location switch + permission only — no fix, so no battery cost. */
    @PluginMethod
    fun getStatus(call: PluginCall) {
        val lm = context.getSystemService(android.content.Context.LOCATION_SERVICE) as LocationManager
        val on = if (Build.VERSION.SDK_INT >= 28) lm.isLocationEnabled
                 else lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
        val perm = when (getPermissionState("location")) {
            PermissionState.GRANTED -> "granted"
            PermissionState.DENIED -> "denied"
            else -> "prompt"
        }
        call.resolve(JSObject().apply { put("locationOn", on); put("permission", perm) })
    }

    @PluginMethod
    fun getFix(call: PluginCall) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermissionCallback")
            return
        }
        fix(call)
    }

    @PermissionCallback
    private fun locationPermissionCallback(call: PluginCall) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Location permission is needed for duty check-in", "PERMISSION_DENIED")
            return
        }
        fix(call)
    }

    @SuppressLint("MissingPermission")
    private fun fix(call: PluginCall) {
        val lm = context.getSystemService(android.content.Context.LOCATION_SERVICE) as LocationManager
        if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER) && !lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            call.reject("Turn on Location in phone settings", "LOCATION_OFF")
            return
        }
        // JS numbers arrive as Integer; getLong() alone would return null.
        val timeout = (call.getInt("timeoutMs")?.toLong() ?: call.getLong("timeoutMs") ?: 20_000L).coerceIn(3_000L, 60_000L)
        val req = CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
            .setMaxUpdateAgeMillis(0)
            .setDurationMillis(timeout)
            .build()
        val cts = CancellationTokenSource()
        LocationServices.getFusedLocationProviderClient(context)
            .getCurrentLocation(req, cts.token)
            .addOnSuccessListener { loc: Location? ->
                if (loc == null) { call.reject("No GPS fix. Step outside and try again", "TIMEOUT"); return@addOnSuccessListener }
                @Suppress("DEPRECATION")
                val mock = if (Build.VERSION.SDK_INT >= 31) loc.isMock else loc.isFromMockProvider
                call.resolve(JSObject().apply {
                    put("lat", loc.latitude)
                    put("lng", loc.longitude)
                    put("acc", Math.round(loc.accuracy).toInt())
                    put("mock", mock)
                    put("at", Instant.ofEpochMilli(loc.time).toString())
                })
            }
            .addOnFailureListener { e -> call.reject(e.message ?: "Location failed", "TIMEOUT") }
    }

    /** Live QR scan (camera only). Resolves { value } or rejects CANCELLED | TIMEOUT | PERMISSION_DENIED | CAMERA_ERROR. */
    @PluginMethod
    fun scanQr(call: PluginCall) {
        if (getPermissionState("camera") != PermissionState.GRANTED) {
            requestPermissionForAlias("camera", call, "cameraPermissionCallback")
            return
        }
        launchScan(call)
    }

    @PermissionCallback
    private fun cameraPermissionCallback(call: PluginCall) {
        if (getPermissionState("camera") != PermissionState.GRANTED) { call.reject("Camera permission required", "PERMISSION_DENIED"); return }
        launchScan(call)
    }

    private fun launchScan(call: PluginCall) {
        val intent = Intent(context, QrScanActivity::class.java)
        call.getString("hint")?.let { intent.putExtra(QrScanActivity.EXTRA_HINT, it) }
        call.getString("sub")?.let { intent.putExtra(QrScanActivity.EXTRA_SUB, it) }
        call.getString("cancelLabel")?.let { intent.putExtra(QrScanActivity.EXTRA_CANCEL, it) }
        call.getString("torchLabel")?.let { intent.putExtra(QrScanActivity.EXTRA_TORCH, it) }
        (call.getInt("timeoutMs")?.toLong() ?: call.getLong("timeoutMs"))?.let { intent.putExtra(QrScanActivity.EXTRA_TIMEOUT_MS, it) }
        startActivityForResult(call, intent, "scanResult")
    }

    @ActivityCallback
    private fun scanResult(call: PluginCall, result: ActivityResult) {
        val value = result.data?.getStringExtra(QrScanActivity.EXTRA_VALUE)
        if (result.resultCode == Activity.RESULT_OK && value != null) {
            call.resolve(JSObject().apply { put("value", value) })
        } else {
            val reason = result.data?.getStringExtra(QrScanActivity.EXTRA_REASON) ?: "CANCELLED"
            call.reject(reason, reason)
        }
    }

    /* ── Supervisor SOS alarm (E1, E4) ── */

    @PluginMethod
    fun startSosWatch(call: PluginCall) {
        val base = call.getString("baseUrl"); val token = call.getString("token")
        if (base.isNullOrBlank() || token.isNullOrBlank()) return call.reject("baseUrl and token needed", "BAD_ARGS")
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            return requestPermissionForAlias("notifications", call, "notificationsCallback")
        }
        SosAlarmService.start(context, base, token)
        call.resolve(sosStatus())
    }

    @PermissionCallback
    private fun notificationsCallback(call: PluginCall) {
        // Even without the notification permission the alarm sound still plays; start anyway.
        SosAlarmService.start(context, call.getString("baseUrl")!!, call.getString("token")!!)
        call.resolve(sosStatus())
    }

    /** D4: monotonic clock (ms since boot) — the user cannot change it, so offline event times can be trusted. */
    @PluginMethod
    fun clock(call: PluginCall) = call.resolve(JSObject().put("elapsed", android.os.SystemClock.elapsedRealtime()).put("wall", System.currentTimeMillis()))

    /** Guard on duty: wake-up alarm + phone-off watch. Started after check-in, stopped at check-out. */
    @PluginMethod
    fun startDutyWatch(call: PluginCall) {
        val base = call.getString("baseUrl"); val token = call.getString("token")
        if (base.isNullOrBlank() || token.isNullOrBlank()) return call.reject("baseUrl and token needed", "BAD_ARGS")
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            return requestPermissionForAlias("notifications", call, "dutyNotificationsCallback")
        }
        DutyWatchService.start(context, base, token)
        call.resolve()
    }

    @PermissionCallback
    private fun dutyNotificationsCallback(call: PluginCall) {
        DutyWatchService.start(context, call.getString("baseUrl")!!, call.getString("token")!!)
        call.resolve()
    }

    @PluginMethod
    fun stopDutyWatch(call: PluginCall) {
        DutyWatchService.stop(context)
        call.resolve()
    }

    @PluginMethod
    fun dutyWatchOn(call: PluginCall) = call.resolve(JSObject().put("on", DutyWatchService.isOn(context)).put("running", DutyWatchService.running))

    @PluginMethod
    fun stopSosWatch(call: PluginCall) {
        SosAlarmService.stop(context)
        call.resolve()
    }

    @PluginMethod
    fun sosWatchStatus(call: PluginCall) = call.resolve(sosStatus())

    private fun sosStatus(): JSObject {
        val pm = context.getSystemService(android.content.Context.POWER_SERVICE) as PowerManager
        val nm = context.getSystemService(android.content.Context.NOTIFICATION_SERVICE) as NotificationManager
        return JSObject().apply {
            put("on", SosAlarmService.isOn(context))
            put("running", SosAlarmService.running)
            put("lastOkAt", SosAlarmService.lastOkAt)
            put("batteryFree", Build.VERSION.SDK_INT < 23 || pm.isIgnoringBatteryOptimizations(context.packageName))
            put("notifications", Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled())
            put("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent())
            put("needsAutostart", KeepAlive.needsAutostart())
            put("maker", Build.MANUFACTURER)
        }
    }

    /** Ask Android to stop putting the app to sleep (needed for the alarm on many Xiaomi / Vivo phones). */
    @SuppressLint("BatteryLife")
    @PluginMethod
    fun allowBackground(call: PluginCall) {
        try {
            val i = if (Build.VERSION.SDK_INT >= 34 && call.getBoolean("fullScreen", false) == true)
                Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}"))
            else Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
            activity.startActivity(i)
        } catch (_: Exception) {
            activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
        }
        call.resolve()
    }

    /** Xiaomi / Oppo / Vivo…: open the maker's Autostart page so the alarm can come back after the app is closed. */
    @PluginMethod
    fun openAutostart(call: PluginCall) {
        val maker = try { KeepAlive.openAutostart(activity) } catch (_: Exception) { false }
        call.resolve(JSObject().put("makerPage", maker))
    }

    /** tel:, whatsapp:, https: — handed to Android (dialer, WhatsApp, browser). */
    @PluginMethod
    fun openUrl(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("url needed")
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) { call.reject("No app can open this", "NO_APP") }
    }

    private var tts: TextToSpeech? = null
    private var ttsReady = false

    /**
     * Site / shift changed: 3 beeps, then the message spoken aloud (Hindi or English voice of the phone).
     * Plays on the notification stream, so it follows the phone's ring volume. No voice installed → beeps only.
     */
    @PluginMethod
    fun announce(call: PluginCall) {
        val text = call.getString("text") ?: ""
        val lang = call.getString("lang") ?: "hi"
        try { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 100).startTone(ToneGenerator.TONE_PROP_BEEP2, 1200) } catch (_: Exception) { }
        val speak = {
            val t = tts
            if (t != null && ttsReady && text.isNotEmpty()) {
                val loc = if (lang == "en") Locale("en", "IN") else Locale("hi", "IN")
                val ok = t.setLanguage(loc)
                if (ok >= TextToSpeech.LANG_AVAILABLE || lang == "en") t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "jgp-notice")
            }
        }
        val h = Handler(Looper.getMainLooper())
        if (tts == null) {
            tts = TextToSpeech(context.applicationContext) { status -> ttsReady = status == TextToSpeech.SUCCESS; h.postDelayed({ speak() }, 1300) }
        } else h.postDelayed({ speak() }, 1300)
        call.resolve()
    }

    override fun handleOnDestroy() { try { tts?.shutdown() } catch (_: Exception) { }; tts = null; super.handleOnDestroy() }
}

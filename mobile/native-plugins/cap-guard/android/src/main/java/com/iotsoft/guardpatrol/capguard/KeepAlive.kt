package com.iotsoft.guardpatrol.capguard

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log

/**
 * Brings the SOS alarm / duty watch back when Android or the phone maker kills them:
 *  - right after the app is swiped away from recents (onTaskRemoved → restart in ~2 s),
 *  - and a 15-minute check while either is on.
 * Starting a foreground service from the background needs the battery exemption (Android 12+), which the
 * supervisor screen asks for. On Xiaomi / Oppo / Vivo phones "Autostart" must be allowed too — see [openAutostart].
 */
object KeepAlive {
    const val ACTION = "com.iotsoft.guardpatrol.KEEPALIVE"
    private const val TAG = "JgpKeepAlive"

    private fun pending(ctx: Context, code: Int) = PendingIntent.getBroadcast(
        ctx, code, Intent(ctx, SosBootReceiver::class.java).setAction(ACTION),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    fun restartSoon(ctx: Context) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val at = SystemClock.elapsedRealtime() + 2_000
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pending(ctx, 1))
        else am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pending(ctx, 1))
    }

    fun scheduleChecks(ctx: Context) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_FIFTEEN_MINUTES, AlarmManager.INTERVAL_FIFTEEN_MINUTES, pending(ctx, 2))
    }

    fun cancelChecksIfIdle(ctx: Context) {
        if (SosAlarmService.isOn(ctx) || DutyWatchService.isOn(ctx)) return
        (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pending(ctx, 2))
    }

    /** Start a service the safe way; if Android refuses (background start limits), log it — the next check retries. */
    fun tryStart(ctx: Context, block: () -> Unit) {
        try { block() } catch (e: Exception) { Log.w(TAG, "restart refused: ${e.javaClass.simpleName}") }
    }

    /** Phone makers that block apps from restarting after a swipe unless the user allows "Autostart". */
    fun needsAutostart(): Boolean = Build.MANUFACTURER.lowercase() in setOf("xiaomi", "redmi", "poco", "oppo", "realme", "vivo", "iqoo", "oneplus", "huawei", "honor", "letv", "asus", "meizu", "tecno", "infinix", "itel")

    /** Opens the maker's Autostart page; falls back to this app's settings page. Returns true if a maker page opened. */
    fun openAutostart(ctx: Context): Boolean {
        val pages = listOf(
            ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
            ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
            ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
            ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"),
            ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"),
            ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            ComponentName("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            ComponentName("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"),
            ComponentName("com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"),
            ComponentName("com.transsion.phonemaster", "com.cyin.himgr.autostart.AutoStartActivity"),
        )
        for (c in pages) {
            try {
                ctx.startActivity(Intent().setComponent(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return true
            } catch (_: Exception) { /* not this maker */ }
        }
        ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return false
    }
}

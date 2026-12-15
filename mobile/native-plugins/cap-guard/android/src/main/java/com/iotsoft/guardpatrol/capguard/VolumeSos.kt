package com.iotsoft.guardpatrol.capguard

import android.os.SystemClock

/**
 * Volume Up pressed 3 times within 1.5 s = SOS. One counter for the open app (MainActivity key events) and one
 * for the on-duty service (media session, app closed / screen locked). After a fire, 10 s of quiet so a fourth
 * press or a held key cannot send a second SOS.
 */
class VolumePresses(private val needed: Int = 3, private val windowMs: Long = 1500, private val quietMs: Long = 10_000) {
    private val times = ArrayDeque<Long>()
    private var firedAt = 0L

    @Synchronized
    fun press(now: Long = SystemClock.elapsedRealtime()): Boolean {
        if (now - firedAt < quietMs) return false
        times.addLast(now)
        while (times.isNotEmpty() && now - times.first() > windowMs) times.removeFirst()
        if (times.size >= needed) { times.clear(); firedAt = now; return true }
        return false
    }

    companion object {
        /** The app is on screen: MainActivity handles the keys, the service ignores them (no double SOS). */
        @JvmStatic @Volatile var appVisible = false
        @JvmField val app = VolumePresses()
        @JvmField val service = VolumePresses()
    }
}

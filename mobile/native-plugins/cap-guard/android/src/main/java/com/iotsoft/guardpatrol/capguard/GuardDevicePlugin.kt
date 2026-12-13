package com.iotsoft.guardpatrol.capguard

import android.Manifest
import android.annotation.SuppressLint
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.time.Instant

@CapacitorPlugin(
    name = "GuardDevice",
    permissions = [Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION])],
)
class GuardDevicePlugin : Plugin() {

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
}

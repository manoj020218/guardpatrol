package com.iotsoft.guardpatrol.capguard

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Live checkpoint QR scanner (kit screen 7). Camera only — there is no way to pick a photo
 * from the gallery. QR format only, latest frame only, ~720p analysis: light enough for
 * low-end phones. Closes itself after a timeout so a forgotten scanner does not drain the battery.
 */
class QrScanActivity : ComponentActivity() {
    companion object {
        const val EXTRA_HINT = "hint"
        const val EXTRA_SUB = "sub"
        const val EXTRA_CANCEL = "cancel"
        const val EXTRA_TORCH = "torch"
        const val EXTRA_TIMEOUT_MS = "timeoutMs"
        const val EXTRA_VALUE = "value"
        const val EXTRA_REASON = "reason"
        private const val REQ_CAMERA = 71
    }

    private lateinit var previewView: PreviewView
    private lateinit var torchBtn: Button
    private var camera: Camera? = null
    private var provider: ProcessCameraProvider? = null
    private var scanner: BarcodeScanner? = null
    private val analysisExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())
    private var torchOn = false
    @Volatile private var finished = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(buildLayout())
        val timeout = intent.getLongExtra(EXTRA_TIMEOUT_MS, 60_000L).coerceIn(10_000L, 300_000L)
        handler.postDelayed({ finishWith(Activity.RESULT_CANCELED, null, "TIMEOUT") }, timeout)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera()
        else ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQ_CAMERA) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) startCamera()
        else finishWith(Activity.RESULT_CANCELED, null, "PERMISSION_DENIED")
    }

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics)

    private fun buildLayout(): View {
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        previewView = PreviewView(this).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE }
        root.addView(previewView, FrameLayout.LayoutParams(-1, -1))
        root.addView(ScanOverlay(this), FrameLayout.LayoutParams(-1, -1))

        val top = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(dp(20f).toInt(), dp(36f).toInt(), dp(20f).toInt(), 0) }
        top.addView(TextView(this).apply {
            text = intent.getStringExtra(EXTRA_HINT) ?: "Point the camera at the checkpoint QR"
            setTextColor(Color.WHITE); textSize = 19f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER
        })
        intent.getStringExtra(EXTRA_SUB)?.takeIf { it.isNotBlank() }?.let { s ->
            top.addView(TextView(this).apply {
                text = s; setTextColor(Color.parseColor("#F5A623")); textSize = 15f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER
                setPadding(0, dp(6f).toInt(), 0, 0)
            })
        }
        root.addView(top, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))

        val bottom = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(dp(16f).toInt(), 0, dp(16f).toInt(), dp(28f).toInt()) }
        torchBtn = pill(intent.getStringExtra(EXTRA_TORCH) ?: "Torch", false).apply { visibility = View.GONE; setOnClickListener { toggleTorch() } }
        val cancel = pill(intent.getStringExtra(EXTRA_CANCEL) ?: "Cancel", false).apply { setOnClickListener { finishWith(Activity.RESULT_CANCELED, null, "CANCELLED") } }
        bottom.addView(torchBtn, LinearLayout.LayoutParams(0, dp(56f).toInt(), 1f).apply { marginEnd = dp(8f).toInt() })
        bottom.addView(cancel, LinearLayout.LayoutParams(0, dp(56f).toInt(), 1f))
        root.addView(bottom, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        // Edge-to-edge (Android 15+): keep Torch / Cancel above the navigation bar, plus 15 dp more room.
        val baseBottom = dp(28f + 15f).toInt()
        bottom.setPadding(dp(16f).toInt(), 0, dp(16f).toInt(), baseBottom)
        root.setOnApplyWindowInsetsListener { _, insets ->
            val nav = if (android.os.Build.VERSION.SDK_INT >= 30) insets.getInsets(android.view.WindowInsets.Type.systemBars()).bottom else @Suppress("DEPRECATION") insets.systemWindowInsetBottom
            bottom.setPadding(dp(16f).toInt(), 0, dp(16f).toInt(), baseBottom + nav)
            insets
        }
        return root
    }

    private fun pill(label: String, on: Boolean) = Button(this).apply {
        text = label; isAllCaps = false; textSize = 16f; typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (on) Color.parseColor("#16233F") else Color.WHITE)
        background = GradientDrawable().apply { cornerRadius = dp(16f); setColor(if (on) Color.parseColor("#F5A623") else Color.parseColor("#66FFFFFF")) }
    }

    private fun toggleTorch() {
        torchOn = !torchOn
        camera?.cameraControl?.enableTorch(torchOn)
        (torchBtn.background as? GradientDrawable)?.setColor(if (torchOn) Color.parseColor("#F5A623") else Color.parseColor("#66FFFFFF"))
        torchBtn.setTextColor(if (torchOn) Color.parseColor("#16233F") else Color.WHITE)
    }

    @Suppress("DEPRECATION")
    private fun startCamera() {
        scanner = BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build())
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            try {
                val p = future.get()
                provider = p
                val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
                val analysis = ImageAnalysis.Builder()
                    .setTargetResolution(Size(720, 1280))
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                analysis.setAnalyzer(analysisExecutor) { proxy -> analyze(proxy) }
                p.unbindAll()
                val cam = p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
                camera = cam
                if (cam.cameraInfo.hasFlashUnit()) torchBtn.visibility = View.VISIBLE
            } catch (e: Exception) {
                finishWith(Activity.RESULT_CANCELED, null, "CAMERA_ERROR")
            }
        }, ContextCompat.getMainExecutor(this))
    }

    @SuppressLint("UnsafeOptInUsageError")
    private fun analyze(proxy: ImageProxy) {
        val media = proxy.image
        val sc = scanner
        if (media == null || sc == null || finished) { proxy.close(); return }
        sc.process(InputImage.fromMediaImage(media, proxy.imageInfo.rotationDegrees))
            .addOnSuccessListener { codes ->
                val value = codes.firstOrNull { !it.rawValue.isNullOrEmpty() }?.rawValue
                if (value != null && !finished) {
                    previewView.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                    finishWith(Activity.RESULT_OK, value, null)
                }
            }
            .addOnCompleteListener { proxy.close() }
    }

    private fun finishWith(code: Int, value: String?, reason: String?) {
        if (finished) return
        finished = true
        handler.removeCallbacksAndMessages(null)
        setResult(code, Intent().apply { value?.let { putExtra(EXTRA_VALUE, it) }; reason?.let { putExtra(EXTRA_REASON, it) } })
        finish()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        try { provider?.unbindAll() } catch (_: Exception) {}
        scanner?.close()
        analysisExecutor.shutdown()
        super.onDestroy()
    }

    /** Dark mask with a clear square window and amber corners. */
    private class ScanOverlay(ctx: Context) : View(ctx) {
        private val mask = Paint().apply { color = Color.parseColor("#99000000") }
        private val corner = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#F5A623"); style = Paint.Style.STROKE; strokeWidth = 10f; strokeCap = Paint.Cap.ROUND }
        private val path = Path()
        override fun onDraw(c: Canvas) {
            val s = minOf(width, height) * 0.68f
            val l = (width - s) / 2f; val t = (height - s) / 2.2f
            val box = RectF(l, t, l + s, t + s)
            path.reset(); path.fillType = Path.FillType.EVEN_ODD
            path.addRect(0f, 0f, width.toFloat(), height.toFloat(), Path.Direction.CW)
            path.addRoundRect(box, 28f, 28f, Path.Direction.CW)
            c.drawPath(path, mask)
            val k = s * 0.14f
            c.drawLine(box.left, box.top, box.left + k, box.top, corner); c.drawLine(box.left, box.top, box.left, box.top + k, corner)
            c.drawLine(box.right, box.top, box.right - k, box.top, corner); c.drawLine(box.right, box.top, box.right, box.top + k, corner)
            c.drawLine(box.left, box.bottom, box.left + k, box.bottom, corner); c.drawLine(box.left, box.bottom, box.left, box.bottom - k, corner)
            c.drawLine(box.right, box.bottom, box.right - k, box.bottom, corner); c.drawLine(box.right, box.bottom, box.right, box.bottom - k, corner)
        }
    }
}

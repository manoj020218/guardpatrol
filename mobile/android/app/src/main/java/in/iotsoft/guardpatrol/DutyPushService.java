package in.iotsoft.guardpatrol;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Site / shift change push (data message, kind=posting) with the app closed or in the background:
 * our own notification + beeps + the change spoken aloud on the ALARM stream. Xiaomi / HyperOS keeps
 * notification sounds of new apps silent, the alarm stream is not muted that way.
 * App on screen → nothing here: the app shows its full-screen card with sound itself.
 * Everything else goes on to Capacitor's push plugin unchanged.
 */
public class DutyPushService extends MessagingService {
    static final String CHANNEL = "duty_alert";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage msg) {
        Map<String, String> d = msg.getData();
        if ("posting".equals(d.get("kind")) && !appOnScreen()) {
            try { alert(d); } catch (Exception ignored) { }
        }
        super.onMessageReceived(msg);
    }

    private boolean appOnScreen() {
        ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
        ActivityManager.getMyMemoryState(info);
        return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
    }

    /** App language as the app saved it (Capacitor Preferences: "jgp.lang" = "\"hi\"" or "\"en\""). */
    private String lang() {
        SharedPreferences p = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String v = p.getString("jgp.lang", "\"hi\"");
        return v != null && v.contains("en") ? "en" : "hi";
    }

    private void alert(Map<String, String> d) throws InterruptedException {
        String lang = lang();
        String title = d.get("en".equals(lang) ? "title_en" : "title_hi");
        String body = d.get("en".equals(lang) ? "body_en" : "body_hi");
        String say = d.get("en".equals(lang) ? "say_en" : "say_hi");
        showNotification(title != null ? title : "Duty changed", body != null ? body : "");

        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
        int before = am.getStreamVolume(AudioManager.STREAM_ALARM);
        int want = Math.max(before, (int) Math.ceil(max * 0.7));
        try { am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0); } catch (Exception ignored) { }

        Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vib != null) {
            long[] pattern = { 0, 500, 200, 500, 200, 500 };
            if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createWaveform(pattern, -1)); else vib.vibrate(pattern, -1);
        }
        try {
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_ALARM, 100);
            for (int i = 0; i < 3; i++) { tg.startTone(ToneGenerator.TONE_PROP_BEEP2, 400); Thread.sleep(600); }
            tg.release();
        } catch (Exception ignored) { }

        if (say != null && !say.isEmpty()) speak(say, lang);
        try { am.setStreamVolume(AudioManager.STREAM_ALARM, before, 0); } catch (Exception ignored) { }
    }

    /** Speaks on the alarm stream and waits for the end (max ~15 s; FCM gives the service about 20 s). */
    private void speak(String text, String lang) throws InterruptedException {
        CountDownLatch ready = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(1);
        final boolean[] ok = { false };
        TextToSpeech tts = new TextToSpeech(getApplicationContext(), status -> { ok[0] = status == TextToSpeech.SUCCESS; ready.countDown(); });
        try {
            if (!ready.await(4, TimeUnit.SECONDS) || !ok[0]) return;
            int r = tts.setLanguage("en".equals(lang) ? new Locale("en", "IN") : new Locale("hi", "IN"));
            if (r < TextToSpeech.LANG_AVAILABLE && !"en".equals(lang)) tts.setLanguage(new Locale("en", "IN"));
            tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { done.countDown(); }
                @Override public void onError(String id) { done.countDown(); }
            });
            Bundle params = new Bundle();
            params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_ALARM);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, "jgp-posting");
            done.await(11, TimeUnit.SECONDS);
        } finally {
            tts.shutdown();
        }
    }

    private void showNotification(String title, String body) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Duty change alert", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Your site or shift was changed (sound is played by the app on the alarm volume)");
            ch.setSound(null, null); // the app plays beeps + voice itself
            ch.enableVibration(false);
            ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 31, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_duty)
            .setColor(0xFFF59E0B)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(pi);
        try { nm.notify(4711, b.build()); } catch (SecurityException ignored) { /* notifications not allowed */ }
    }
}

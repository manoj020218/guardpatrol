package in.iotsoft.guardpatrol;

import android.view.KeyEvent;
import com.getcapacitor.BridgeActivity;
import com.iotsoft.guardpatrol.capguard.VolumePresses;

public class MainActivity extends BridgeActivity {
    /** App on screen: Volume Up pressed 3 times within 1.5 s opens the SOS screen (the volume still changes). */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_VOLUME_UP && event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            if (VolumePresses.app.press(android.os.SystemClock.elapsedRealtime()) && bridge != null) {
                bridge.triggerWindowJSEvent("jgpVolumeSos");
            }
        }
        return super.dispatchKeyEvent(event);
    }
}

package com.vickeyentertainment.clashinkathmandu;

import android.os.Bundle;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(ScreenModePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    /** The game reads Bluetooth / USB controllers through the web Gamepad API, which only gets the controller's
     *  buttons and sticks while the WebView has focus. */
    @Override
    public void onResume() {
        super.onResume();
        focusGame();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) focusGame();
    }

    private void focusGame() {
        if (getBridge() == null) return;
        WebView wv = getBridge().getWebView();
        if (wv != null) {
            wv.setFocusable(true);
            wv.setFocusableInTouchMode(true);
            wv.requestFocus();
        }
    }

    /** Android turns an unhandled controller B button (and some pads' own Back key) into BACK, which would close the
     *  game. Keys from a controller go to the game instead; the phone's own Back button is untouched. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int src = event.getSource();
        boolean fromPad = (src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
            || (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
            || KeyEvent.isGamepadButton(event.getKeyCode());
        if (fromPad && event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().dispatchKeyEvent(event);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}

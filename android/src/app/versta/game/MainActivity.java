package app.versta.game;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowInsets;
import android.widget.FrameLayout;

/** Вся игра — одна страница из assets, показанная на весь экран. Интернет приложению не нужен и не разрешён. */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                       // сохранения
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);                                 // крупный системный шрифт не должен ломать вёрстку
        s.setAllowContentAccess(false);
        web.setBackgroundColor(0xff0b0c0e);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true;                                // со страницы игры никуда не уходим
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        // с Android 15 окно заходит под вырез камеры: отодвигаем игру, чтобы кнопки и часы не прятались за ним
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff000000);
        root.addView(web);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                try {                                       // вырезы появились в Android 9, а собираемся мы и под старые
                    Object c = WindowInsets.class.getMethod("getDisplayCutout").invoke(insets);
                    if (c == null) v.setPadding(0, 0, 0, 0);
                    else v.setPadding(side(c, "Left"), side(c, "Top"), side(c, "Right"), side(c, "Bottom"));
                } catch (Exception e) {
                    v.setPadding(0, 0, 0, 0);
                }
                return insets;
            }
        });
        setContentView(root);
        web.loadUrl("file:///android_asset/index.html");
    }

    private static int side(Object cutout, String name) throws Exception {
        return (Integer) cutout.getClass().getMethod("getSafeInset" + name).invoke(cutout);
    }

    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.verstaAway&&verstaAway(true)", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.verstaAway&&verstaAway(false)", null);
        hideBars();
    }

    /** «Назад»: в игре открывает паузу и закрывает окна, на титульном экране сворачивает приложение. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.verstaBack?verstaBack():false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String used) {
                if (!"true".equals(used)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}

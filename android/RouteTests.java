import com.occultkranti.dhundbhujia.GameActivity;
import android.net.Uri;
import java.lang.reflect.Method;

public class RouteTests {
    static int total;
    static void check(String method, String arg, Object expected) throws Exception {
        boolean uri=method.equals("trustedGame")||method.equals("bundled");
        Method m=GameActivity.class.getDeclaredMethod(method,uri?Uri.class:String.class);
        m.setAccessible(true);
        Object result=m.invoke(null,uri?Uri.parse(arg):arg);
        if(!expected.equals(result))throw new AssertionError(method+" returned "+result+" for "+arg);
        total++;
    }
    public static void main(String[] args) throws Exception {
        check("compatible","107.0.1234.1",false);
        check("compatible","108.0.1204.2",true);
        check("compatible","140.3.1234.1",true);
        check("compatible","unknown",false);
        check("mime","assets/fried.png","image/png");
        check("mime","assets/brass.webp","image/webp");
        check("mime","physics-worker.js","text/javascript");
        check("mime","assets/fraunces.woff2","font/woff2");
        check("mime","bowls/12-b.json","application/json");
        check("mime","index.html","text/html");
        check("mime","daily.css","text/css");
        check("mime","lib/rapier.wasm","application/wasm");
        check("bundled","https://appassets.androidplatform.net/",true);
        check("bundled","https://appassets.androidplatform.net/physics-worker.js",true);
        check("bundled","https://occultkranti.com/dhundbhujia/",false);
        check("trustedGame","https://occultkranti.com/dhundbhujia/#link",true);
        check("trustedGame","https://occultkranti.com/dhundbhujia/api/board",true);
        check("trustedGame","https://occultkranti.com/dhundbhujia/api/start",true);
        check("trustedGame","https://occultkranti.com/other/",false);
        check("trustedGame","https://accounts.google.com/",false);
        check("trustedGame","http://occultkranti.com/dhundbhujia/",false);
        System.out.println(total+" Android URI, MIME, and WebView compatibility checks passed.");
    }
}

package com.occultkranti.dhundbhujia;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.shadows.ShadowWebView;
import org.robolectric.android.controller.ActivityController;
import android.webkit.*;
import android.content.pm.PackageInfo;
import android.net.Uri;
import java.util.*;
import android.widget.FrameLayout;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35,shadows={ShellTest.DeviceWebView.class})
@GraphicsMode(GraphicsMode.Mode.LEGACY)
public class ShellTest {
 @Implements(WebView.class)
 public static class DeviceWebView extends ShadowWebView {
   @Implementation protected static PackageInfo getCurrentWebViewPackage(){
    PackageInfo p=new PackageInfo();p.versionName="130.0.8888.1";return p;
   }
   @Implementation protected void onResume(){}
   @Implementation protected void onPause(){}
 }
 static final String ORIGIN="https://appassets.androidplatform.net/";
 static final String REMOTE="https://occultkranti.com/dhundbhujia/";
 static class Req implements WebResourceRequest{
  final Uri url;final boolean main;
  Req(String location,boolean main){url=Uri.parse(location);this.main=main;}
  public Uri getUrl(){return url;}public boolean isForMainFrame(){return main;}
  public boolean isRedirect(){return false;}public boolean hasGesture(){return main;}
  public String getMethod(){return "GET";}public Map<String,String> getRequestHeaders(){return Collections.emptyMap();}
 }
 @Test public void startsAndLoads() throws Exception {
  ActivityController<GameActivity> state=Robolectric.buildActivity(GameActivity.class).setup();
  GameActivity app=state.get();
  java.lang.reflect.Field f=GameActivity.class.getDeclaredField("board");f.setAccessible(true);
  WebView view=(WebView)f.get(app);
  assertNotNull("The Activity must present its game view",view);
  assertEquals(ORIGIN,Shadows.shadowOf(view).getLastLoadedUrl());
  WebViewClient c=Shadows.shadowOf(view).getWebViewClient();
  assertTrue(view.getSettings().getJavaScriptEnabled());
  assertTrue(view.getSettings().getDomStorageEnabled());
  assertFalse(view.getSettings().getAllowFileAccess());
  assertFalse(view.getSettings().getAllowContentAccess());
  assertNull(c.shouldInterceptRequest(view,new Req(REMOTE+"api/board",false)));
  assertTrue(c.shouldOverrideUrlLoading(view,new Req(REMOTE+"#link",true)));
  assertEquals(REMOTE+"#link",Shadows.shadowOf(app).getNextStartedActivity().getDataString());
  assertEquals(404,c.shouldInterceptRequest(view,new Req("https://example.com/",false)).getStatusCode());
  for(String file:Arrays.asList("","assets/fried.png","physics-worker.js","daily.js","daily.css","lib/rapier.js","bowls/1.json","bowls/12-b.json")){
    WebResourceResponse r=c.shouldInterceptRequest(view,new Req(ORIGIN+file,file.isEmpty()));
    assertEquals(file,200,r.getStatusCode());assertTrue(r.getData().readAllBytes().length>100);
  }
  int files=0;
  try(java.util.zip.ZipFile z=new java.util.zip.ZipFile(System.getProperty("test.apk"))){
    java.util.Enumeration<? extends java.util.zip.ZipEntry> entries=z.entries();
    while(entries.hasMoreElements()){
      java.util.zip.ZipEntry entry=entries.nextElement();
      if(entry.isDirectory()||!entry.getName().startsWith("assets/game/"))continue;
      String asset=entry.getName().substring("assets/game/".length());
      WebResourceResponse r=c.shouldInterceptRequest(view,new Req(ORIGIN+asset,asset.equals("index.html")));
      assertEquals(asset,200,r.getStatusCode());
      assertArrayEquals(asset,z.getInputStream(entry).readAllBytes(),r.getData().readAllBytes());
      assertNotEquals("application/octet-stream",r.getMimeType());
      files++;
    }
  }
  assertTrue(files>45);
  System.out.println("Verified "+files+" signed APK assets from the Android client.");
  state.pause().resume().pause().stop().destroy();
 }
 @Test @Config(qualifiers="land") public void landscape() throws Exception {
   startsAndLoads();
 }
}

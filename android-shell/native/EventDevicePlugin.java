package ch.dynoforce.event;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.print.PrintManager;
import android.print.PrintAttributes;
import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="EventDevice")
public class EventDevicePlugin extends Plugin {
  static void fullscreen(Activity a,boolean enabled) {
    a.getWindow().getDecorView().setSystemUiVisibility(enabled
      ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
        View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
      : View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }
  @PluginMethod public void setFullscreen(PluginCall call) {
    getActivity().runOnUiThread(()->{fullscreen(getActivity(),Boolean.TRUE.equals(call.getBoolean("enabled",true)));call.resolve();});
  }
  @PluginMethod public void setKiosk(PluginCall call) {
    getActivity().runOnUiThread(()->{
      try{
        if(Boolean.TRUE.equals(call.getBoolean("enabled",false)))getActivity().startLockTask();
        else getActivity().stopLockTask();
        call.resolve();
      }catch(Exception e){call.reject("Bildschirmfixierung nicht verfügbar",e);}
    });
  }
  private WebView printView;
  @PluginMethod public void printHtml(PluginCall call) {
    String html=call.getString("html");
    if(html==null){call.reject("Kein Dokument");return;}
    getActivity().runOnUiThread(()->{
      try{
        printView=new WebView(getActivity());
        printView.getSettings().setJavaScriptEnabled(false);
        printView.setWebViewClient(new WebViewClient(){
          private boolean submitted=false;
          @Override public void onPageFinished(WebView view,String url){
            if(submitted)return;submitted=true;
            try{
              PrintManager pm=(PrintManager)getActivity().getSystemService(Context.PRINT_SERVICE);
              pm.print("DynoForce Event",view.createPrintDocumentAdapter("DynoForce Event"),new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
              call.resolve();
            }catch(Exception e){call.reject("Drucken nicht möglich",e);}
          }
        });
        printView.loadDataWithBaseURL("https://event.dynoforce.ch/",html,"text/html","UTF-8",null);
      }catch(Exception e){call.reject("Drucken nicht möglich",e);}
    });
  }
  @PluginMethod public void openPowerSchedule(PluginCall call) {
    getActivity().runOnUiThread(() -> {
      // Lenovo hosts the schedule in a private fragment. Open its public parent.
      Intent system = new Intent(Intent.ACTION_MAIN).setClassName(
          "com.android.settings", "com.android.settings.Settings$SystemDashboardActivity");
      try {
        getActivity().startActivity(system);
        call.resolve();
      } catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
        call.reject("Öffne Android-Einstellungen → System → Schedule power on & off.");
      }
    });
  }
  @PluginMethod public void openUpdates(PluginCall call) {
    getActivity().runOnUiThread(()->{
      try{getActivity().startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/Vadergit/Dynoforce_Event_Website/releases")));call.resolve();}
      catch(Exception e){call.reject("Updates konnten nicht geöffnet werden",e);}
    });
  }
}

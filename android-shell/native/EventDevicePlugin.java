package ch.dynoforce.event;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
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
  @PluginMethod public void openUpdates(PluginCall call) {
    getActivity().runOnUiThread(()->{
      try{getActivity().startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/Vadergit/Dynoforce_Event_Website/releases")));call.resolve();}
      catch(Exception e){call.reject("Updates konnten nicht geöffnet werden",e);}
    });
  }
}

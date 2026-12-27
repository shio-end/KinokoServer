package app.oshi.kinoko;

import android.content.Context;
import android.net.*;
import android.os.SystemClock;
import java.net.*;
import java.util.*;

final class Networks {
  static final String PACKAGE = "com.tailscale.ipn";
  private static volatile Routes recent;
  private static long checked = -5000;

  static synchronized Routes inspect(Context ctx, boolean force) {
    long t = SystemClock.elapsedRealtime();
    if (!force && recent != null && t - checked < 3000) return recent;
    Routes table = new Routes();
    try {
      table.installed = ctx.getPackageManager().getApplicationInfo(PACKAGE, 0).enabled;
    } catch (Exception ignored) {
    }
    try {
      ConnectivityManager cm = ctx.getSystemService(ConnectivityManager.class);
      for (Network net : cm.getAllNetworks()) {
        try {
          LinkProperties lp = cm.getLinkProperties(net);
          if (lp == null || lp.getInterfaceName() == null) continue;
          Routes.Nic n = table.nic(lp.getInterfaceName());
          NetworkCapabilities caps = cm.getNetworkCapabilities(net);
          if (caps != null) {
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
              n.vpn = true;
              n.cell = false;
              for (InetAddress dns : lp.getDnsServers())
                if (dns.getHostAddress().equals("100.100.100.100") || Routes.tail6(dns))
                  n.tsHint = true;
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) n.cell = true;
            else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) n.wifi = true;
          }
          for (LinkAddress link : lp.getLinkAddresses()) n.add(link.getAddress());
        } catch (Exception ignored) {
        }
      }
    } catch (Exception ignored) {
    }
    try {
      for (NetworkInterface it : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        try {
          if (it.isLoopback() || !it.isUp()) continue;
          Routes.Nic nic = table.nic(it.getName());
          for (InetAddress a : Collections.list(it.getInetAddresses())) nic.add(a);
        } catch (Exception ignored) {
        }
      }
    } catch (Exception ignored) {
    }
    table.build();
    recent = table;
    checked = t;
    return table;
  }
}

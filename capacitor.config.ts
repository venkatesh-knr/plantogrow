import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.plantogrow.app',
  appName: 'PlanToGrow',
  webDir: 'dist',
  android: {
    backgroundColor: '#F5F8F7',
    // Android 15 draws apps edge-to-edge: keep content clear of the status and navigation bars
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#0B7D63',
    },
  },
};

export default config;

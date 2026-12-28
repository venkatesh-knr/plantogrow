import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.plantogrow.app',
  appName: 'PlanToGrow',
  webDir: 'dist',
  android: {
    backgroundColor: '#F5F8F7',
    // MainActivity keeps the app clear of the system bars and of the on-screen keyboard
    adjustMarginsForEdgeToEdge: 'disable',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#0B7D63',
    },
  },
};

export default config;

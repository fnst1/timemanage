import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chronoflow.timemanage',
  appName: 'ChronoFlow',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#f8fafc',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;

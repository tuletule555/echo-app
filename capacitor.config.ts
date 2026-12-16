import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.echo.narrative',
  appName: '回声 Echo',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#F4F7F6',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
    StatusBar: {
      overlaysWebView: true,
    },
  },
};

export default config;

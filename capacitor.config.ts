import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'la.kongchan.bill',
  appName: 'ກອງຈັນ ອອກບິນ',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6F4EF',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;

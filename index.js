import './polyfill';
import { registerGlobals } from '@livekit/react-native';
try {
  registerGlobals();
} catch (e) {
  console.log('registerGlobals error:', e);
}

import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);

// polyfill.js - İlk ve en başta çalışması gereken web polyfill'leri
import 'web-streams-polyfill/dist/polyfill.js';

if (typeof global.DOMException === 'undefined') {
  global.DOMException = class DOMException extends Error {
    constructor(message = '', name = 'Error') {
      super(message);
      this.name = name;
    }
  };
}

if (typeof global.navigator === 'undefined') {
  global.navigator = {};
}
if (!global.navigator.userAgent) {
  global.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 11) ReactNative';
}

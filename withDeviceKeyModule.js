const fs = require('fs');
const path = require('path');
const { withMainApplication, withDangerousMod, withXcodeProject, IOSConfig } = require('@expo/config-plugins');

const ALIAS = 'duspatikasi_v10_guide_key';

function getDeviceKeyModuleKt(pkg) {
  return `package ${pkg}

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec

class DeviceKeyModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "DeviceKeyModule"

  private fun ensureKeyEntry(): KeyStore.PrivateKeyEntry {
    val ks = KeyStore.getInstance("AndroidKeyStore")
    ks.load(null)
    if (!ks.containsAlias("${ALIAS}")) {
      val kpg = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
      val spec = KeyGenParameterSpec.Builder(
        "${ALIAS}",
        KeyProperties.PURPOSE_SIGN
      )
        .setDigests(KeyProperties.DIGEST_SHA256)
        .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
        .build()
      kpg.initialize(spec)
      kpg.generateKeyPair()
    }
    return ks.getEntry("${ALIAS}", null) as KeyStore.PrivateKeyEntry
  }

  private fun toFixed32(v: BigInteger): ByteArray {
    val raw = v.toByteArray()
    val out = ByteArray(32)
    if (raw.size == 32) return raw
    if (raw.size > 32) {
      System.arraycopy(raw, raw.size - 32, out, 0, 32)
    } else {
      System.arraycopy(raw, 0, out, 32 - raw.size, raw.size)
    }
    return out
  }

  @ReactMethod
  fun getPublicKeyHex(promise: Promise) {
    try {
      val entry = ensureKeyEntry()
      val pub = entry.certificate.publicKey as ECPublicKey
      val w = pub.w
      val x = toFixed32(w.affineX)
      val y = toFixed32(w.affineY)
      val full = ByteArray(65)
      full[0] = 0x04
      System.arraycopy(x, 0, full, 1, 32)
      System.arraycopy(y, 0, full, 33, 32)
      val hex = full.joinToString("") { "%02x".format(it) }
      promise.resolve(hex)
    } catch (e: Exception) {
      promise.reject("KEY_ERR", e.message, e)
    }
  }

  @ReactMethod
  fun getKeySecurityLevel(promise: Promise) {
    try {
      val entry = ensureKeyEntry()
      val kf = KeyFactory.getInstance(entry.privateKey.algorithm, "AndroidKeyStore")
      val keyInfo = kf.getKeySpec(entry.privateKey, KeyInfo::class.java)
      val level = if (Build.VERSION.SDK_INT >= 31) {
        when (keyInfo.securityLevel) {
          KeyProperties.SECURITY_LEVEL_STRONGBOX -> "STRONGBOX"
          KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT -> "TRUSTED_ENVIRONMENT"
          KeyProperties.SECURITY_LEVEL_SOFTWARE -> "SOFTWARE"
          else -> "UNKNOWN"
        }
      } else {
        @Suppress("DEPRECATION")
        if (keyInfo.isInsideSecureHardware) "SECURE_HARDWARE_LEGACY" else "SOFTWARE_LEGACY"
      }
      promise.resolve(level)
    } catch (e: Exception) {
      promise.resolve("ERROR:" + (e.message ?: "unknown"))
    }
  }

  @ReactMethod
  fun signChallenge(message: String, promise: Promise) {
    try {
      val entry = ensureKeyEntry()
      val sig = Signature.getInstance("SHA256withECDSA")
      sig.initSign(entry.privateKey)
      sig.update(message.toByteArray(Charsets.UTF_8))
      val der = sig.sign()
      promise.resolve(Base64.encodeToString(der, Base64.NO_WRAP))
    } catch (e: Exception) {
      promise.reject("SIGN_ERR", e.message, e)
    }
  }
}
`;
}

function getDeviceKeyPackageKt(pkg) {
  return `package ${pkg}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class DeviceKeyPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(DeviceKeyModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

// iOS Objective-C Bridge Header & Implementation for Secure Enclave / Keychain (P-256)
function getDeviceKeyModuleM() {
  return `#import <React/RCTBridgeModule.h>
#import <Security/Security.h>
#import <CommonCrypto/CommonDigest.h>

@interface DeviceKeyModule : NSObject <RCTBridgeModule>
@end

@implementation DeviceKeyModule

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

static NSString *const kKeyTag = @"com.duspatikasi.v10.guide_key";

- (SecKeyRef)getOrCreateKey:(BOOL *)isSecureEnclave {
  NSData *tag = [kKeyTag dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary *getquery = @{
    (__bridge id)kSecClass: (__bridge id)kSecClassKey,
    (__bridge id)kSecAttrApplicationTag: tag,
    (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
    (__bridge id)kSecReturnRef: @YES
  };

  SecKeyRef key = NULL;
  OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)getquery, (CFTypeRef *)&key);
  if (status == errSecSuccess && key != NULL) {
    if (isSecureEnclave) *isSecureEnclave = YES;
    return key;
  }

  // Secure Enclave denemesi
  CFErrorRef error = NULL;
  SecAccessControlRef access = SecAccessControlCreateWithFlags(
    kCFAllocatorDefault,
    kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    kSecAccessControlPrivateKeyUsage,
    &error
  );

  NSDictionary *attributes = nil;
  if (access && !error) {
    attributes = @{
      (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
      (__bridge id)kSecAttrKeySizeInBits: @256,
      (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
      (__bridge id)kSecPrivateKeyAttrs: @{
        (__bridge id)kSecAttrIsPermanent: @YES,
        (__bridge id)kSecAttrApplicationTag: tag,
        (__bridge id)kSecAttrAccessControl: (__bridge id)access
      }
    };
    key = SecKeyCreateRandomKey((__bridge CFDictionaryRef)attributes, &error);
  }

  if (key != NULL && !error) {
    if (isSecureEnclave) *isSecureEnclave = YES;
    if (access) CFRelease(access);
    return key;
  }

  // Fallback: Standart Donanım/Yazılım Keychain P-256
  if (error) { CFRelease(error); error = NULL; }
  attributes = @{
    (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
    (__bridge id)kSecAttrKeySizeInBits: @256,
    (__bridge id)kSecPrivateKeyAttrs: @{
      (__bridge id)kSecAttrIsPermanent: @YES,
      (__bridge id)kSecAttrApplicationTag: tag
    }
  };
  key = SecKeyCreateRandomKey((__bridge CFDictionaryRef)attributes, &error);
  if (isSecureEnclave) *isSecureEnclave = NO;
  if (access) CFRelease(access);
  return key;
}

RCT_EXPORT_METHOD(getPublicKeyHex:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  @try {
    BOOL isEnclave = NO;
    SecKeyRef privateKey = [self getOrCreateKey:&isEnclave];
    if (!privateKey) {
      reject(@"KEY_ERR", @"iOS Keychain anahtari olusturulamadi", nil);
      return;
    }
    SecKeyRef publicKey = SecKeyCopyPublicKey(privateKey);
    CFRelease(privateKey);
    if (!publicKey) {
      reject(@"KEY_ERR", @"Public key cikarilamadi", nil);
      return;
    }

    CFErrorRef error = NULL;
    NSData *pubData = (__bridge_transfer NSData *)SecKeyCopyExternalRepresentation(publicKey, &error);
    CFRelease(publicKey);

    if (error || !pubData) {
      reject(@"KEY_ERR", @"Public key verisi alinamadi", nil);
      if (error) CFRelease(error);
      return;
    }

    const unsigned char *bytes = (const unsigned char *)[pubData bytes];
    NSMutableString *hex = [NSMutableString stringWithCapacity:pubData.length * 2];
    for (NSUInteger i = 0; i < pubData.length; i++) {
      [hex appendFormat:@"%02x", bytes[i]];
    }
    resolve(hex);
  } @catch (NSException *exception) {
    reject(@"KEY_ERR", exception.reason, nil);
  }
}

RCT_EXPORT_METHOD(getKeySecurityLevel:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  @try {
    BOOL isEnclave = NO;
    SecKeyRef privateKey = [self getOrCreateKey:&isEnclave];
    if (privateKey) CFRelease(privateKey);
    if (isEnclave) {
      resolve(@"SECURE_ENCLAVE");
    } else {
      resolve(@"KEYCHAIN_PROTECTED");
    }
  } @catch (NSException *exception) {
    resolve(@"ERROR");
  }
}

RCT_EXPORT_METHOD(signChallenge:(NSString *)message resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  @try {
    BOOL isEnclave = NO;
    SecKeyRef privateKey = [self getOrCreateKey:&isEnclave];
    if (!privateKey) {
      reject(@"SIGN_ERR", @"Private key alinamadi", nil);
      return;
    }

    NSData *dataToSign = [message dataUsingEncoding:NSUTF8StringEncoding];
    CFErrorRef error = NULL;
    
    // iOS SecKeyCreateSignature ecdsaSignatureMessageX962SHA256 kullanarak ANSI X9.62 DER formatında imza üretir
    NSData *signature = (__bridge_transfer NSData *)SecKeyCreateSignature(
      privateKey,
      kSecKeyAlgorithmECDSASignatureMessageX962SHA256,
      (__bridge CFDataRef)dataToSign,
      &error
    );
    CFRelease(privateKey);

    if (error || !signature) {
      reject(@"SIGN_ERR", @"Imzalama basarisiz", nil);
      if (error) CFRelease(error);
      return;
    }

    NSString *base64Sig = [signature base64EncodedStringWithOptions:0];
    resolve(base64Sig);
  } @catch (NSException *exception) {
    reject(@"SIGN_ERR", exception.reason, nil);
  }
}

@end
`;
}

module.exports = function withDeviceKeyModule(config) {
  // Android Konfigürasyonu
  config = withMainApplication(config, (cfg) => {
    const pkg = cfg.modResults.packageName || 'com.duspatikasi.rehber.v10';
    let contents = cfg.modResults.contents;
    if (!contents.includes('DeviceKeyPackage()')) {
      contents = contents.replace(
        'val packages = PackageList(this).packages',
        `val packages = PackageList(this).packages.toMutableList()\n            packages.add(${pkg}.DeviceKeyPackage())`
      );
      cfg.modResults.contents = contents;
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkg = cfg.android?.package || 'com.duspatikasi.rehber.v10';
      const pkgPath = pkg.split('.');
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...pkgPath
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'DeviceKeyModule.kt'), getDeviceKeyModuleKt(pkg), 'utf8');
      fs.writeFileSync(path.join(targetDir, 'DeviceKeyPackage.kt'), getDeviceKeyPackageKt(pkg), 'utf8');
      return cfg;
    },
  ]);

  // iOS Konfigürasyonu (DeviceKeyModule.m)
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectName = cfg.modRequest.projectName || 'duspatikasimobil';
      const targetDir = path.join(cfg.modRequest.platformProjectRoot, projectName);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'DeviceKeyModule.m'), getDeviceKeyModuleM(), 'utf8');
      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const projectName = cfg.modRequest.projectName || 'duspatikasimobil';
    const filepath = `${projectName}/DeviceKeyModule.m`;
    if (!cfg.modResults.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath,
        groupName: projectName,
        project: cfg.modResults,
      });
    }
    return cfg;
  });

  return config;
};

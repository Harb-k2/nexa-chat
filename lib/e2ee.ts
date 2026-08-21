import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import nacl from "tweetnacl";
import * as naclUtil from "tweetnacl-util";
import { Platform } from "react-native";

export type DeviceIdentity = {
  deviceId: string;
  publicKey: string;
  secretKey: string;
  protocolVersion: "nexa-box-v1";
};

export type RecipientDevice = { deviceId: string; identityPublicKey: string };
export type CiphertextEnvelope = { recipientDeviceId: string; nonce: string; ciphertext: string };
export type EncryptedAttachmentBytes = { ciphertext: Uint8Array; key: string; nonce: string };

const IDENTITY_PREFIX = "nexa.e2ee.identity.";
let initialized = false;

function configureRandomSource() {
  if (initialized) return;
  nacl.setPRNG((target, length) => target.set(Crypto.getRandomBytes(length)));
  initialized = true;
}

async function readPrivateValue(key: string) {
  if (Platform.OS === "web") {
    if (typeof window === "undefined" || !window.isSecureContext) throw new Error("التشفير يتطلب اتصال HTTPS آمنًا على الويب.");
    return window.sessionStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function writePrivateValue(key: string, value: string) {
  if (Platform.OS === "web") {
    if (typeof window === "undefined" || !window.isSecureContext) throw new Error("التشفير يتطلب اتصال HTTPS آمنًا على الويب.");
    window.sessionStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

async function removePrivateValue(key: string) {
  if (Platform.OS === "web") {
    if (typeof window === "undefined" || !window.isSecureContext) throw new Error("التشفير يتطلب اتصال HTTPS آمنًا على الويب.");
    window.sessionStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function getOrCreateDeviceIdentity(userId: number): Promise<DeviceIdentity> {
  configureRandomSource();
  const storageKey = `${IDENTITY_PREFIX}${userId}`;
  const stored = await readPrivateValue(storageKey);
  if (stored) return JSON.parse(stored) as DeviceIdentity;
  const keyPair = nacl.box.keyPair();
  const identity: DeviceIdentity = {
    deviceId: Crypto.randomUUID(),
    publicKey: naclUtil.encodeBase64(keyPair.publicKey),
    secretKey: naclUtil.encodeBase64(keyPair.secretKey),
    protocolVersion: "nexa-box-v1",
  };
  await writePrivateValue(storageKey, JSON.stringify(identity));
  return identity;
}

export async function rotateDeviceIdentity(userId: number) {
  await removePrivateValue(`${IDENTITY_PREFIX}${userId}`);
  return getOrCreateDeviceIdentity(userId);
}

export async function fingerprint(publicKey: string) {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, publicKey);
  return hex.match(/.{1,4}/g)?.slice(0, 12).join(" ") ?? hex;
}

export function encryptForDevices(plaintext: string, sender: DeviceIdentity, recipients: RecipientDevice[]): CiphertextEnvelope[] {
  configureRandomSource();
  const senderSecretKey = naclUtil.decodeBase64(sender.secretKey);
  const payload = naclUtil.decodeUTF8(plaintext);
  return recipients.map((recipient) => {
    const nonce = Crypto.getRandomBytes(nacl.box.nonceLength);
    const ciphertext = nacl.box(payload, nonce, naclUtil.decodeBase64(recipient.identityPublicKey), senderSecretKey);
    return { recipientDeviceId: recipient.deviceId, nonce: naclUtil.encodeBase64(nonce), ciphertext: naclUtil.encodeBase64(ciphertext) };
  });
}

export function decryptEnvelope(envelope: { nonce: string; ciphertext: string; senderPublicKey: string }, identity: DeviceIdentity) {
  configureRandomSource();
  const plaintext = nacl.box.open(
    naclUtil.decodeBase64(envelope.ciphertext),
    naclUtil.decodeBase64(envelope.nonce),
    naclUtil.decodeBase64(envelope.senderPublicKey),
    naclUtil.decodeBase64(identity.secretKey),
  );
  if (!plaintext) throw new Error("فشل التحقق من رسالة مشفرة.");
  return naclUtil.encodeUTF8(plaintext);
}

export function encryptAttachmentBytes(bytes: Uint8Array): EncryptedAttachmentBytes {
  configureRandomSource();
  const key = Crypto.getRandomBytes(nacl.secretbox.keyLength);
  const nonce = Crypto.getRandomBytes(nacl.secretbox.nonceLength);
  return { ciphertext: nacl.secretbox(bytes, nonce, key), key: naclUtil.encodeBase64(key), nonce: naclUtil.encodeBase64(nonce) };
}

export function decryptAttachmentBytes(ciphertext: Uint8Array, key: string, nonce: string) {
  configureRandomSource();
  const bytes = nacl.secretbox.open(ciphertext, naclUtil.decodeBase64(nonce), naclUtil.decodeBase64(key));
  if (!bytes) throw new Error("فشل التحقق من المرفق المشفر.");
  return bytes;
}

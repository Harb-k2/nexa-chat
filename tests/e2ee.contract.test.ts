import nacl from "tweetnacl";
import * as naclUtil from "tweetnacl-util";
import { describe, expect, it } from "vitest";
import { deviceRegistrationSchema, encryptedMessageSchema } from "../server/schemas";
import { appRouter } from "../server/routers";

describe("E2EE message contract", () => {
  it("accepts only public device material during device registration", () => {
    const pair = nacl.box.keyPair();
    const payload = deviceRegistrationSchema.parse({
      deviceId: "77777777-7777-4777-8777-777777777777",
      identityPublicKey: naclUtil.encodeBase64(pair.publicKey),
      protocolVersion: "nexa-box-v1",
    });
    expect(payload).not.toHaveProperty("secretKey");
    expect(payload.identityPublicKey).toHaveLength(44);
  });

  it("normalizes encrypted message input without a plaintext content field", () => {
    const payload = encryptedMessageSchema.parse({
      conversationId: 12,
      senderDeviceId: "11111111-1111-4111-8111-111111111111",
      type: "text",
      envelopes: [{
        recipientDeviceId: "22222222-2222-4222-8222-222222222222",
        nonce: naclUtil.encodeBase64(nacl.randomBytes(nacl.box.nonceLength)),
        ciphertext: naclUtil.encodeBase64(nacl.randomBytes(48)),
      }],
      content: "هذا النص يجب ألا يصل إلى الخادم",
    });
    expect(payload).not.toHaveProperty("content");
    expect(payload.envelopes).toHaveLength(1);
  });

  it("decrypts a ciphertext only with the intended private device key", () => {
    const sender = nacl.box.keyPair();
    const recipient = nacl.box.keyPair();
    const outsider = nacl.box.keyPair();
    const nonce = nacl.randomBytes(nacl.box.nonceLength);
    const secret = naclUtil.decodeUTF8("رسالة Nexa المشفرة");
    const ciphertext = nacl.box(secret, nonce, recipient.publicKey, sender.secretKey);
    expect(naclUtil.encodeUTF8(nacl.box.open(ciphertext, nonce, sender.publicKey, recipient.secretKey)!)).toBe("رسالة Nexa المشفرة");
    expect(nacl.box.open(ciphertext, nonce, sender.publicKey, outsider.secretKey)).toBeNull();
  });

  it("does not expose a legacy plaintext send procedure", () => {
    const messages = appRouter._def.procedures;
    expect(messages).not.toHaveProperty("messages.send");
    expect(messages).toHaveProperty("e2ee.send");
  });

  it("encrypts attachment bytes independently from the message envelope", () => {
    const key = nacl.randomBytes(nacl.secretbox.keyLength);
    const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
    const source = naclUtil.decodeUTF8("private attachment bytes");
    const encrypted = nacl.secretbox(source, nonce, key);
    expect(naclUtil.encodeUTF8(nacl.secretbox.open(encrypted, nonce, key)!)).toBe("private attachment bytes");
  });
});

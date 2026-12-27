import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { b64urlToBytes, bytesToB64url, encryptPayload, generateVapidKeys } from "./webPush.server";

describe("web push encryption", () => {
  it("produces the RFC 8291 example message", async () => {
    const asPublic = b64urlToBytes("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC", crv: "P-256",
        x: bytesToB64url(asPublic.slice(1, 33)), y: bytesToB64url(asPublic.slice(33, 65)),
        d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
      },
      { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"],
    );
    const out = await encryptPayload(
      "When I grow up, I want to be a watermelon",
      "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      "BTBZMqHH6r4Tts7J_aSIgg",
      { salt: b64urlToBytes("DGv6ra1nlYgDCS1FRnbzlw"), localKey: { publicKey: asPublic, privateKey } },
    );
    assert.equal(
      bytesToB64url(out),
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("generates a browser-usable public key and a private key that stays separate", async () => {
    const keys = await generateVapidKeys();
    const pub = b64urlToBytes(keys.publicKey);
    assert.equal(pub.length, 65);
    assert.equal(pub[0], 4);
    assert.equal(typeof keys.privateJwk.d, "string");
  });
});

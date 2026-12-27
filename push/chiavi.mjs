/* Crea la coppia di chiavi delle notifiche.   Uso:  node push/chiavi.mjs
   La privata finisce in push/.dev.vars, che non va su GitHub; la pubblica si stampa e si copia
   in VAPID_PUBLIC_KEY (index.html delle due app e push/wrangler.toml).
   Cambiare chiavi obbliga ogni telefono a disattivare e riattivare le notifiche: per questo non sovrascrive. */
import { writeFileSync } from "node:fs";
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
const local = [8765, 8766, 8767, 8080].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]).join(",");
writeFileSync(new URL(".dev.vars", import.meta.url), `VAPID_PRIVATE_KEY=${d}\nORIGINS=${local}\n`, { flag: "wx", mode: 0o600 });
console.log(Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url"));

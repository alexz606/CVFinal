# Privacy and hardening: secure context, camera, Permissions-Policy, nosniff, untrusted input

**Sources**
- Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
- `getUserMedia()` security: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- Permissions-Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
- X-Content-Type-Options: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options
- `crossOriginIsolated` / SharedArrayBuffer: https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated
- Apple HIG Privacy: https://developer.apple.com/design/human-interface-guidelines/privacy

## The promise: nothing leaves the device
HIG Privacy: "Process data on the device where possible." "Request access only to data that you actually need."
**Checks:**
1. Network: after first load, no request goes to another origin. Extraction and saving make **no** requests at all.
   Verified technique (example 02): `performance.getEntriesByType('resource')` lists every loaded resource, and 0 were off-origin.
2. Code: no analytics, no remote fonts/CDNs, no error-reporting SDKs, no `fetch` to third parties.
3. Headers: `connect-src 'self'` makes accidental exfiltration fail loudly.

## Camera
- `getUserMedia` "can only be used in secure contexts; in insecure contexts, navigator.mediaDevices is undefined".
- Request only on user action; `audio: false`; stop all tracks when done (verified in frontend example 02).
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()` limits the camera to our origin (no iframes) and
  turns the other features off.

## Other headers
- `X-Content-Type-Options: nosniff` stops MIME sniffing. Scripts must then have a JS MIME type, and Netlify serves `.js` correctly.
- `Referrer-Policy: no-referrer`: the app links out rarely, but there is no reason to leak URLs.
- COOP/COEP only if a threaded OpenCV build is adopted (SharedArrayBuffer needs `crossOriginIsolated`).

## Untrusted input
- File names, EXIF text and imported JSON are attacker-controlled. **Never** pass them to `innerHTML`. **Verified**
  (example 02): `innerHTML` with `cat.jpg<img src=x onerror=…>` executed script; `textContent` rendered it literally.
- Decode images only through `createImageBitmap` / `<img>`. Never `eval` imported data. Validate imported library JSON
  against the schema before writing to IndexedDB.

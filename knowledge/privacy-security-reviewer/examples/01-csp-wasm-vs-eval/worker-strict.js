// Same probe served under three URLs, each with a different CSP response header (see headers.json).
// A dedicated worker gets its CSP from its OWN script response, not from the page.
self.onmessage = async () => {
  const out = {};
  try {
    const bytes = await (await fetch('add.wasm')).arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes);   // needs 'wasm-unsafe-eval' (or 'unsafe-eval')
    out.wasm = `ok add(2,3)=${instance.exports.add(2, 3)}`;
  } catch (e) { out.wasm = `${e.name}`; }
  try {
    out.newFunction = `ok ${new Function('a', 'b', 'return a + b')(2, 3)}`; // Embind-style codegen needs 'unsafe-eval'
  } catch (e) { out.newFunction = `${e.name}`; }
  postMessage(out);
};

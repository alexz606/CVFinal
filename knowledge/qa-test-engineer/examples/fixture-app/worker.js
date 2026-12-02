// Fixture worker: loads the engine like the real worker loads opencv.js.
try {
  importScripts('engine.js');                       // throws NetworkError if the file fails to load
  Promise.resolve(self.engine).then(() => postMessage({ type: 'ready' }));
} catch (e) {
  postMessage({ type: 'fatal', error: `${e.name}: ${e.message}` });
}

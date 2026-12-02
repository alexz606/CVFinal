// Stand-in for opencv.js 4.13.0: exposes a Promise that resolves when "compiled".
self.engine = new Promise((resolve) => setTimeout(() => resolve({ version: 'fixture' }), 50));

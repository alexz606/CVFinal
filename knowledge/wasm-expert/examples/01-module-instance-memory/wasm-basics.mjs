// Example 01 — Module, Instance and Memory with a hand-assembled 55-byte Wasm binary.
// Shows: compile/instantiate, calling an export, linear memory in 64 KiB pages, and that
// Memory.grow() DETACHES the old ArrayBuffer (why OpenCV.js typed views must be re-read).
// Run: node wasm-basics.mjs     (also writes add.wasm for example 02)
// Sources: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts
//          https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
//          https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

// (module
//   (memory (export "memory") 1)
//   (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add))
const bytes = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,             // magic "\0asm", version 1
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f,       // type section: (i32,i32)->i32
  0x03, 0x02, 0x01, 0x00,                                     // function section: func 0 uses type 0
  0x05, 0x03, 0x01, 0x00, 0x01,                               // memory section: 1 memory, min 1 page
  0x07, 0x10, 0x02,                                           // export section, 2 exports
  0x03, 0x61, 0x64, 0x64, 0x00, 0x00,                         //   "add"    -> func 0
  0x06, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 0x02, 0x00,       //   "memory" -> memory 0
  0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b, // code: local.get 0, local.get 1, i32.add, end
]);
writeFileSync(new URL('../02-streaming-and-mime/add.wasm', import.meta.url), bytes);

assert.ok(WebAssembly.validate(bytes), 'bytes are a valid module');
const module = await WebAssembly.compile(bytes);              // Module: compiled, stateless, shareable
console.log('exports:', WebAssembly.Module.exports(module));   // [{name:'add',kind:'function'},{name:'memory',kind:'memory'}]
const instance = await WebAssembly.instantiate(module);         // Instance: module + its state
const { add, memory } = instance.exports;
assert.equal(add(2, 40), 42);
console.log('add(2, 40) =', add(2, 40));

// Linear memory: a growable ArrayBuffer measured in 64 KiB pages
assert.equal(memory.buffer.byteLength, 65536);
const view = new Uint8Array(memory.buffer);
view[0] = 7;
const prevPages = memory.grow(1);                                // returns previous size in pages
console.log(`grew from ${prevPages} to ${memory.buffer.byteLength / 65536} pages`);
assert.equal(prevPages, 1);
assert.equal(memory.buffer.byteLength, 131072);
// The old view is now DETACHED: length 0, data only reachable through a fresh view
console.log('old view length after grow:', view.length);
assert.equal(view.length, 0);
assert.equal(new Uint8Array(memory.buffer)[0], 7, 'data preserved, reachable via a new view');
console.log('OK 01-module-instance-memory');

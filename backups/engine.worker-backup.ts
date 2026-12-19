/// <reference lib="webworker" />

declare const self: DedicatedWorkerGlobalScope;

const engine = new Worker(
  '/stockfish/stockfish-nnue-16-single.js'
);

engine.onmessage = (event: MessageEvent<string>) => {
  self.postMessage(event.data);
};

engine.onerror = (event) => {
  self.postMessage('error: ' + event.message);
};

self.onmessage = (event: MessageEvent<string>) => {
  engine.postMessage(event.data);
};

engine.postMessage('uci');
engine.postMessage('isready');

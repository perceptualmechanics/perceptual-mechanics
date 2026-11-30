// Runs one gate's export in a worker thread and posts back what it returns,
// so the build's longest gates run beside the rest (vite.config.js).
import { parentPort, workerData } from 'node:worker_threads';

const { file, name, args } = workerData;
parentPort.postMessage((await import(file))[name](...args));

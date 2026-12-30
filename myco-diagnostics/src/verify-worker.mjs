import {workerData,parentPort} from 'node:worker_threads';
import {audit} from './audit.mjs';
parentPort.postMessage(audit(workerData));

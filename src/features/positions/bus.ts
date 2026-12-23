import "server-only";
import { EventEmitter } from "node:events";

// Общая «шина» внутри сервера: приём точек сообщает о новых данных, поток SSE их рассылает.
// Хранится в globalThis, чтобы в режиме разработки не создавалась заново при каждой правке.
const g = globalThis as unknown as { __positionsBus?: EventEmitter };
export const positionsBus = g.__positionsBus ?? new EventEmitter();
positionsBus.setMaxListeners(100);
g.__positionsBus = positionsBus;

export const POSITIONS_CHANGED = "changed";

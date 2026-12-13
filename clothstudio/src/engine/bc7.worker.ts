// Comprimarea BC7 pe un fir separat, ca editorul să nu înghețe la export.
import { bc7Rows } from './bc7';

self.onmessage = (e: MessageEvent<{ w: number; h: number; data: Uint8Array; rowStart: number; rowEnd: number; job: number }>) => {
  const { w, h, data, rowStart, rowEnd, job } = e.data;
  const out = bc7Rows(w, h, data, rowStart, rowEnd);
  (self as unknown as Worker).postMessage({ job, out }, [out.buffer]);
};

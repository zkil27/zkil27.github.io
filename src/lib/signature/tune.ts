/** Dev only (`?sig=tune`): a small panel that moves the signature's live params. Values print to the console to paste into params.ts. */
import { SIG } from './params';

type Num = { [K in keyof typeof SIG]: (typeof SIG)[K] extends number ? K : never }[keyof typeof SIG];
const ROWS: [Num, number, number, number][] = [
  ['strength', 0, 3, 0.05],
  ['restPaper', 0, 0.2, 0.005],
  ['restInk', 0, 0.2, 0.005],
  ['loosePaper', 0, 0.4, 0.005],
  ['looseInk', 0, 0.4, 0.005],
  ['idleRest', 0, 1, 0.05],
  ['breathAmount', 0, 1, 0.05],
  ['breathCycle', 2, 30, 1],
  ['lightPaper', 0, 1, 0.01],
  ['lightInk', 0, 1, 0.01],
  ['lightLen', 0, 1.2, 0.05],
  ['lightSize', 0.3, 2, 0.05],
  ['lightSpeed', 0, 3, 0.05],
  ['lightX', 0, 1, 0.01],
  ['lightY', 0, 1, 0.01],
];

export function mountTune() {
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;right:12px;bottom:12px;z-index:9999;padding:10px 12px;border-radius:8px;background:rgba(20,20,22,.88);color:#eceae6;font:12px/1.5 ui-monospace,monospace;display:grid;gap:4px;min-width:250px';
  const log = () => console.log('[signature]', JSON.stringify(SIG));
  for (const [k, min, max, step] of ROWS) {
    const row = document.createElement('label');
    row.style.cssText = 'display:grid;grid-template-columns:90px 1fr 44px;gap:6px;align-items:center';
    const out = document.createElement('span');
    const inp = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: String(SIG[k]) });
    out.textContent = String(SIG[k]);
    inp.oninput = () => {
      (SIG[k] as number) = Number(inp.value);
      out.textContent = inp.value;
      dispatchEvent(new Event('scroll'));
    };
    inp.onchange = log;
    row.append(k, inp, out);
    box.append(row);
  }
  for (const k of ['light', 'breath', 'flush'] as const) {
    const row = document.createElement('label');
    const inp = Object.assign(document.createElement('input'), { type: 'checkbox', checked: SIG[k] });
    inp.onchange = () => {
      SIG[k] = inp.checked;
      log();
    };
    row.append(inp, ' ' + k);
    box.append(row);
  }
  document.body.append(box);
  return () => box.remove();
}

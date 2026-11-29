import { SIM_W, VH } from '../../../shared/run.js';

export const V = { W: SIM_W, H: VH, DPR: 1, S: 1, VW: SIM_W, OY: 0, OX: 0 };
export const viewTop = () => 0;
export const canvas = null;
export const toVirtual = (e) => ({ x: e.clientX, y: e.clientY });

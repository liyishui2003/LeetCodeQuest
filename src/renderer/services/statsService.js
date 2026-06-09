import { get } from './api';

export const getStats = () => get('/api/stats');
export const getHeatmap = () => get('/api/heatmap');
export const getAcCurve = () => get('/api/ac-curve');

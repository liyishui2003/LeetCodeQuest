import { get, post } from './api';

export const getUserSettings = () => get('/api/user-settings');
export const saveUserSettings = (settings) => post('/api/user-settings', settings);

export const getStreak = () => get('/api/streak');

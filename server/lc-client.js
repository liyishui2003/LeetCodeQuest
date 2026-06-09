/**
 * lc-client.js — LeetCode CN 代理客户端
 */
require('dotenv').config({ path: __dirname + '/.env' });
const axios = require('axios');
const { LEETCODE_BASE_URL } = require('./constants');

const cookie = process.env.LEETCODE_COOKIE || '';
const csrf = process.env.LEETCODE_CSRF_TOKEN || '';
const BASE_URL = LEETCODE_BASE_URL;

const lcClient = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Cookie': cookie,
        'x-csrftoken': csrf,
        'Origin': BASE_URL,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
    }
});

module.exports = lcClient;

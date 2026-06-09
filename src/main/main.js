/**
 * main.js — Electron 主进程入口（极简版）
 *
 * Node Server 和 Python AI 服务由外部 start.sh 负责启动，
 * 本文件只负责：创建 BrowserWindow + IPC 处理。
 */

'use strict';

const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');

let mainWindow = null;
let grindLockEnabled = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    center: true,
    title: '算法训练',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));

  // 开发模式开 DevTools
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // 死磕模式：拦截关闭事件
  mainWindow.on('close', (e) => {
    if (grindLockEnabled) {
      e.preventDefault();
      mainWindow.webContents.send('grind-close-blocked');
    }
  });
}

// IPC
ipcMain.on('set-grind-lock', (_, enabled) => { grindLockEnabled = enabled; });
ipcMain.on('release-grind-lock', () => { grindLockEnabled = false; });

// 应用生命周期
app.on('ready', createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

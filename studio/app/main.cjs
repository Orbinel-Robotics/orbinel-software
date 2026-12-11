// Orbinel Studio, finestra desktop (Electron). Tutto gira in locale, senza rete.
// La pagina si carica dal protocollo studio:// (i file di questa cartella), così gli STL del
// robot si leggono con fetch come nel browser.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { pathToFileURL } = require('url');

const RADICE = __dirname;
protocol.registerSchemesAsPrivileged([
  { scheme: 'studio', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let finestra = null;
let modificato = false;

async function serviFile(richiesta) {
  const percorso = path.normalize(path.join(RADICE, decodeURIComponent(new URL(richiesta.url).pathname)));
  if (!percorso.startsWith(RADICE + path.sep)) return new Response('vietato', { status: 403 });
  try {
    await fs.access(percorso);
  } catch {
    return new Response('non trovato', { status: 404 });   // es. pacchetto.bin: la scena ripiega sugli STL
  }
  return net.fetch(pathToFileURL(percorso).toString());
}

const manda = comando => finestra && finestra.webContents.send('comando', comando);

function menu() {
  const voce = (label, accelerator, comando) => ({ label, accelerator, click: () => manda(comando) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu', label: 'Orbinel Studio' },
    {
      label: 'File',
      submenu: [
        voce('Nuovo programma', 'CmdOrCtrl+N', 'nuovo'),
        voce('Apri…', 'CmdOrCtrl+O', 'apri'),
        { type: 'separator' },
        voce('Salva', 'CmdOrCtrl+S', 'salva'),
        voce('Salva con nome…', 'Shift+CmdOrCtrl+S', 'salvaCome'),
        { type: 'separator' },
        voce('Esporta .orb per il robot…', 'CmdOrCtrl+E', 'esporta'),
        { type: 'separator' },
        { role: 'close', label: 'Chiudi finestra' },
      ],
    },
    {
      label: 'Modifica',
      submenu: [
        voce('Annulla', 'CmdOrCtrl+Z', 'annulla'),
        voce('Ripristina', 'Shift+CmdOrCtrl+Z', 'ripristina'),
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'selectAll', label: 'Seleziona tutto' },
      ],
    },
    {
      label: 'Vista',
      submenu: [
        { role: 'togglefullscreen', label: 'Schermo intero' },
        { type: 'separator' },
        { role: 'reload', label: 'Ricarica' },
        { role: 'toggleDevTools', label: 'Strumenti per sviluppatori' },
      ],
    },
    { role: 'windowMenu', label: 'Finestra' },
  ]));
}

function creaFinestra() {
  finestra = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 680,
    title: 'Orbinel Studio',
    backgroundColor: '#0B0D10',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: path.join(RADICE, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  finestra.loadURL('studio://app/index.html');

  // niente link esterni dentro la finestra
  finestra.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  finestra.webContents.on('will-navigate', e => e.preventDefault());

  finestra.on('close', e => {
    if (!modificato) return;
    const scelta = dialog.showMessageBoxSync(finestra, {
      type: 'warning',
      buttons: ['Annulla', 'Chiudi senza salvare'],
      defaultId: 0,
      cancelId: 0,
      message: 'Il programma ha modifiche non salvate.',
      detail: 'Se chiudi adesso le perdi. Per tenerle: Annulla, poi File › Salva.',
    });
    if (scelta === 0) e.preventDefault();
  });
  finestra.on('closed', () => { finestra = null; });
}

const filtri = {
  orbs: [{ name: 'Programma di Orbinel Studio', extensions: ['orbs'] }],
  orb: [{ name: 'Programma per il robot', extensions: ['orb'] }],
};

function cartellaProgrammi() {
  return path.join(app.getPath('documents'), 'Orbinel Studio');
}

ipcMain.handle('apri', async () => {
  await fs.mkdir(cartellaProgrammi(), { recursive: true });
  const r = await dialog.showOpenDialog(finestra, {
    defaultPath: cartellaProgrammi(), filters: filtri.orbs, properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const percorso = r.filePaths[0];
  return { percorso, testo: await fs.readFile(percorso, 'utf8') };
});

ipcMain.handle('scegliDoveSalvare', async (_e, nome, tipo) => {
  await fs.mkdir(cartellaProgrammi(), { recursive: true });
  const r = await dialog.showSaveDialog(finestra, {
    defaultPath: path.join(cartellaProgrammi(), path.basename(String(nome))),
    filters: filtri[tipo] || filtri.orbs,
  });
  return r.canceled ? null : r.filePath;
});

// scrive solo file .orbs e .orb: sono gli unici che l'app salva
ipcMain.handle('scrivi', async (_e, percorso, testo) => {
  if (!/\.orbs?$/i.test(String(percorso))) throw new Error('estensione non prevista');
  await fs.writeFile(percorso, String(testo), 'utf8');
  return true;
});

ipcMain.on('titolo', (_e, titolo, conModifiche) => {
  modificato = !!conModifiche;
  if (finestra) {
    finestra.setTitle(String(titolo));
    finestra.setDocumentEdited(modificato);
  }
});

app.setAboutPanelOptions({
  applicationName: 'Orbinel Studio',
  applicationVersion: app.getVersion(),
  copyright: '© 2026 Orbinel Robotics. Software proprietario, versione di prova: non ridistribuire.',
});

app.whenReady().then(() => {
  protocol.handle('studio', serviFile);
  menu();
  creaFinestra();
  app.on('activate', () => { if (!finestra) creaFinestra(); });
});

app.on('window-all-closed', () => app.quit());

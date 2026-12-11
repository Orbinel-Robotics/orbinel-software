// Ponte tra la pagina di Studio e il Mac: dialoghi Apri e Salva, scrittura dei file, titolo,
// comandi del menu. La pagina non ha altro accesso al disco.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studio', {
  apri: () => ipcRenderer.invoke('apri'),
  scegliDoveSalvare: (nome, tipo) => ipcRenderer.invoke('scegliDoveSalvare', nome, tipo),
  scrivi: (percorso, testo) => ipcRenderer.invoke('scrivi', percorso, testo),
  titolo: (titolo, modificato) => ipcRenderer.send('titolo', titolo, modificato),
  suComando: fn => ipcRenderer.on('comando', (_e, comando) => fn(comando)),
});

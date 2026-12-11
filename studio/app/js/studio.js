// Orbinel Studio: programma a passi e punti, robot nella vista 3D, simulazione, file.
// Il programma si salva in .orbs (JSON, si riapre e si modifica) e si esporta in .orb (il file
// che va al robot). Specifica del .orb: Orbinel/docs/controller-kheiron.md.
'use strict';

const $ = s => document.querySelector(s);
const ponte = window.studio || null;              // Electron (preload.cjs); nel browser c'è il ripiego
const virgola = (x, c = 1) => (+x).toFixed(c).replace('.', ',').replace(/,0+$/, '');
const numero = s => parseFloat(String(s).replace(',', '.'));
const arrotonda = x => Math.round(x * 100) / 100;
const nuovoId = () => Math.random().toString(36).slice(2, 10);

const TIPI = {
  ptp: 'PTP', lin: 'LIN', pinza: 'Pinza', attesa: 'Attesa', velocita: 'Velocità',
  ripeti: 'Ripeti', home: 'Home', commento: 'Nota',
};

function programmaNuovo() {
  return {
    formato: 'orbinel-studio', versione: 1, nome: 'nuovo-programma', robot: ROBOT.modello,
    punti: [],
    passi: [{ id: nuovoId(), tipo: 'velocita', valore: 50 }, { id: nuovoId(), tipo: 'home' }],
  };
}

const st = {
  prog: null,
  scelto: null,              // id del passo scelto
  puntoScelto: null,         // nome del punto evidenziato
  q: ROBOT.home.slice(),     // posa del robot nella vista
  pinza: ROBOT.pinza.disegno,
  percorso: null,            // file .orbs aperto
  modificato: false,
  esp: null, sim: null,      // esportazione e simulazione del programma attuale
  t: 0, gioca: false,
  indietro: [], avanti: [],
};
let scena;

// ---------- modifiche al programma, con annulla ----------

function cambia(fn) {
  st.indietro.push(JSON.stringify(st.prog));
  if (st.indietro.length > 300) st.indietro.shift();
  st.avanti = [];
  fn(st.prog);
  st.modificato = true;
  aggiorna();
}

function annulla() {
  if (!st.indietro.length) return;
  st.avanti.push(JSON.stringify(st.prog));
  st.prog = JSON.parse(st.indietro.pop());
  st.modificato = true;
  aggiorna();
}

function ripristina() {
  if (!st.avanti.length) return;
  st.indietro.push(JSON.stringify(st.prog));
  st.prog = JSON.parse(st.avanti.pop());
  st.modificato = true;
  aggiorna();
}

function trova(id, lista = st.prog.passi, genitore = null) {
  for (let i = 0; i < lista.length; i++) {
    const p = lista[i];
    if (p.id === id) return { lista, i, passo: p, genitore };
    if (p.tipo === 'ripeti') {
      const r = trova(id, p.passi, p);
      if (r) return r;
    }
  }
  return null;
}

function visita(fn, lista = st.prog.passi) {
  for (const p of lista) { fn(p); if (p.tipo === 'ripeti') visita(fn, p.passi); }
}

function nomePuntoLibero() {
  const usati = new Set(st.prog.punti.map(p => p.nome));
  let n = 1;
  while (usati.has('P' + n)) n++;
  return 'P' + n;
}

function aggiungiPasso(tipo) {
  const p = { id: nuovoId(), tipo };
  cambia(prog => {
    switch (tipo) {
      case 'ptp':
      case 'lin': {
        const nome = nomePuntoLibero();
        prog.punti.push({ nome, q: st.q.map(arrotonda), pinza: arrotonda(st.pinza) });
        p.punto = nome;
        p.v = tipo === 'lin' ? 20 : null;
        break;
      }
      case 'pinza': p.mm = Math.round(st.pinza * 10) / 10; break;
      case 'attesa': p.secondi = 1; break;
      case 'velocita': p.valore = 50; break;
      case 'ripeti': p.volte = 2; p.passi = []; break;
      case 'commento': p.testo = ''; break;
    }
    const dove = st.scelto && trova(st.scelto);
    if (!dove) prog.passi.push(p);
    else if (dove.passo.tipo === 'ripeti') dove.passo.passi.push(p);   // dentro il Ripeti scelto
    else dove.lista.splice(dove.i + 1, 0, p);
  });
  seleziona(p.id, false);
  if (tipo === 'commento') setTimeout(() => $('#proprieta input')?.focus(), 0);
}

function sposta(verso) {
  const d = st.scelto && trova(st.scelto);
  if (!d) return;
  const j = d.i + verso;
  if (j < 0 || j >= d.lista.length) return;
  cambia(() => { d.lista.splice(d.i, 1); d.lista.splice(j, 0, d.passo); });
}

function dentro() {
  const d = st.scelto && trova(st.scelto);
  if (!d || d.i === 0) return;
  const sopra = d.lista[d.i - 1];
  if (sopra.tipo !== 'ripeti') { avviso('Dentro: sopra a questo passo deve esserci un Ripeti'); return; }
  cambia(() => { d.lista.splice(d.i, 1); sopra.passi.push(d.passo); });
}

function fuori() {
  const d = st.scelto && trova(st.scelto);
  if (!d || !d.genitore) return;
  const g = trova(d.genitore.id);
  cambia(() => { d.lista.splice(d.i, 1); g.lista.splice(g.i + 1, 0, d.passo); });
}

function duplica() {
  const d = st.scelto && trova(st.scelto);
  if (!d) return;
  const doppione = JSON.parse(JSON.stringify(d.passo));
  const rinumera = p => { p.id = nuovoId(); if (p.tipo === 'ripeti') p.passi.forEach(rinumera); };
  rinumera(doppione);
  cambia(() => d.lista.splice(d.i + 1, 0, doppione));
  seleziona(doppione.id, false);
}

function elimina() {
  const d = st.scelto && trova(st.scelto);
  if (!d) return;
  const vicino = d.lista[d.i + 1] || d.lista[d.i - 1] || d.genitore;
  cambia(() => d.lista.splice(d.i, 1));
  seleziona(vicino ? vicino.id : null, false);
}

function rinominaPunto(vecchio, nuovo) {
  nuovo = nuovo.trim();
  if (nuovo === vecchio) return;
  if (!/^[A-Za-z0-9_]{1,12}$/.test(nuovo)) { avviso('Nome del punto: lettere, cifre e _ (massimo 12)', true); return; }
  if (st.prog.punti.some(p => p.nome === nuovo)) { avviso(`Esiste già un punto ${nuovo}`, true); return; }
  cambia(prog => {
    prog.punti.find(p => p.nome === vecchio).nome = nuovo;
    visita(p => { if (p.punto === vecchio) p.punto = nuovo; });
  });
  if (st.puntoScelto === vecchio) st.puntoScelto = nuovo;
}

function usiDelPunto(nome) {
  let n = 0;
  visita(p => { if (p.punto === nome) n++; });
  return n;
}

// ---------- calcolo: esportazione, simulazione, percorso ----------

function ricalcola() {
  st.esp = Orb.esporta(st.prog, ROBOT);
  st.sim = Orb.simula(st.esp.testo, ROBOT);
  st.t = Math.min(st.t, st.sim.durata);
  disegnaPercorso();
}

function disegnaPercorso() {
  if (!scena || !$('#cPercorso').checked) { scena?.mostraPercorso(null); return; }
  const punti = [];
  const visti = new Set();
  for (const s of st.sim.segmenti) {
    if (punti.length > 8000) break;
    if (s.qDa === s.qA) continue;
    if (visti.has(s.riga)) continue;                // nei Ripeti lo stesso tratto si disegna una volta
    visti.add(s.riga);
    const corsa = Math.max(...s.qA.map((v, j) => Math.abs(v - s.qDa[j])));
    const n = Math.max(1, Math.ceil(corsa / 3));
    for (let k = 0; k <= n; k++)
      punti.push(diretta(s.qDa.map((v, j) => v + (s.qA[j] - v) * k / n)).tcp);
  }
  scena.mostraPercorso(punti);
}

// ---------- disegno dell'interfaccia ----------

function aggiorna() {
  if (st.scelto && !trova(st.scelto)) st.scelto = null;
  ricalcola();
  disegnaAlbero();
  disegnaProprieta();
  disegnaPunti();
  disegnaTesta();
  disegnaControllo();
  aggiornaTempo();
  salvaBozza();
}

function dettaglio(p) {
  switch (p.tipo) {
    case 'ptp': case 'lin': return (p.punto || '?') + (p.v ? ` · ${virgola(p.v, 0)}%` : '');
    case 'pinza': return `${virgola(p.mm)} mm`;
    case 'attesa': return `${virgola(p.secondi, 2)} s`;
    case 'velocita': return `${virgola(p.valore, 0)}%`;
    case 'ripeti': return `${p.volte} ${p.volte === 1 ? 'volta' : 'volte'}`;
    case 'home': return 'posizione di riposo';
    case 'commento': return p.testo || '';
  }
  return '';
}

function erroriPerPasso() {
  const m = new Map();
  for (const e of st.esp.errori) if (e.id) m.set(e.id, (m.get(e.id) ? m.get(e.id) + '\n' : '') + e.messaggio);
  return m;
}

function disegnaAlbero() {
  const albero = $('#albero');
  const errori = erroriPerPasso();
  const frammento = document.createDocumentFragment();
  let conta = 0;
  const riga = (p, livello) => {
    conta++;
    const d = document.createElement('div');
    d.className = 'passo' + (p.id === st.scelto ? ' scelto' : '') + (errori.has(p.id) ? ' errore' : '');
    d.dataset.id = p.id;
    d.style.paddingLeft = 16 + livello * 24 + 'px';
    const tipo = document.createElement('span');
    tipo.className = 'tipo';
    tipo.textContent = TIPI[p.tipo] || p.tipo;
    const det = document.createElement('span');
    det.className = 'dettaglio';
    det.textContent = dettaglio(p);
    if (p.tipo === 'commento') det.classList.add('tenue');
    d.append(tipo, det);
    if (errori.has(p.id)) {
      const s = document.createElement('span');
      s.className = 'segno';
      d.title = errori.get(p.id);
      d.append(s);
    }
    frammento.append(d);
    if (p.tipo === 'ripeti') {
      p.passi.forEach(f => riga(f, livello + 1));
      const fine = document.createElement('div');
      fine.className = 'passo fine';
      fine.style.paddingLeft = 16 + livello * 24 + 'px';
      fine.textContent = 'fine Ripeti';
      frammento.append(fine);
    }
  };
  st.prog.passi.forEach(p => riga(p, 0));
  if (!st.prog.passi.length) {
    const vuoto = document.createElement('div');
    vuoto.className = 'nota';
    vuoto.style.padding = '8px 16px';
    vuoto.textContent = 'Programma vuoto: muovi il robot e premi + PTP per salvare il primo punto.';
    frammento.append(vuoto);
  }
  albero.textContent = '';
  albero.append(frammento);
  $('#riassunto').textContent = `${conta} passi`;
  evidenziaAttivo();
}

let attivoId = null;
function evidenziaAttivo(id = attivoId) {
  attivoId = id;
  document.querySelectorAll('.passo.attivo').forEach(e => e.classList.remove('attivo'));
  if (id) document.querySelector(`.passo[data-id="${id}"]`)?.classList.add('attivo');
}

function campo(etichetta, input) {
  const c = document.createElement('div');
  c.className = 'campo';
  const l = document.createElement('label');
  l.textContent = etichetta;
  c.append(l, input);
  return c;
}

function inputNumero(valore, { min, max, vuoto = '' } = {}, quando) {
  const i = document.createElement('input');
  i.type = 'text';
  i.inputMode = 'decimal';
  i.value = valore == null ? '' : virgola(valore, 2);
  i.placeholder = vuoto;
  i.addEventListener('change', () => {
    if (i.value.trim() === '' && vuoto) return quando(null);
    let v = numero(i.value);
    if (!Number.isFinite(v)) { i.value = valore == null ? '' : virgola(valore, 2); return; }
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    quando(v);
  });
  return i;
}

function pulsante(testo, quando, classe = 'piccolo') {
  const b = document.createElement('button');
  b.className = classe;
  b.textContent = testo;
  b.addEventListener('click', quando);
  return b;
}

function fila(...figli) {
  const f = document.createElement('div');
  f.className = 'fila';
  f.append(...figli);
  return f;
}

function nota(testo, errore = false) {
  const n = document.createElement('div');
  n.className = 'nota' + (errore ? ' errore' : '');
  n.textContent = testo;
  return n;
}

function disegnaProprieta() {
  const box = $('#proprieta');
  box.textContent = '';
  const d = st.scelto && trova(st.scelto);
  if (!d) return;
  const p = d.passo;
  const titolo = document.createElement('h2');
  titolo.textContent = TIPI[p.tipo];
  box.append(titolo);
  const modifica = fn => cambia(() => fn(trova(p.id).passo));

  switch (p.tipo) {
    case 'ptp':
    case 'lin': {
      const sel = document.createElement('select');
      for (const pt of st.prog.punti) {
        const o = document.createElement('option');
        o.value = o.textContent = pt.nome;
        sel.append(o);
      }
      sel.value = p.punto;
      sel.addEventListener('change', () => modifica(x => { x.punto = sel.value; }));
      box.append(campo('Punto', sel));
      box.append(campo('Velocità %', inputNumero(p.v, { min: 1, max: 100, vuoto: 'quella del programma' },
        v => modifica(x => { x.v = v; }))));
      const pt = st.prog.punti.find(x => x.nome === p.punto);
      if (pt) {
        const tcp = diretta(pt.q).tcp;
        const usi = usiDelPunto(pt.nome);
        box.append(nota(`${pt.nome}: X ${virgola(tcp[0], 0)} · Y ${virgola(tcp[1], 0)} · Z ${virgola(tcp[2], 0)} mm` +
          (usi > 1 ? ` · usato in ${usi} passi` : '')));
        box.append(fila(
          pulsante('Vai al punto', () => { st.q = pt.q.slice(); st.pinza = pt.pinza ?? st.pinza; fermaSimulazione(); mostraPosa(); }),
          pulsante('Aggiorna il punto qui', () => {
            cambia(prog => {
              const x = prog.punti.find(y => y.nome === pt.nome);
              x.q = st.q.map(arrotonda);
              x.pinza = arrotonda(st.pinza);
            });
            avviso(`${pt.nome} spostato nella posizione attuale`);
          }),
        ));
      }
      box.append(nota(p.tipo === 'lin'
        ? 'La pinza va dritta fino al punto. Nel file diventa una serie di piccoli PTP.'
        : 'I giunti partono e arrivano insieme: il percorso della pinza è curvo.'));
      break;
    }
    case 'pinza':
      box.append(campo('Apertura mm', inputNumero(p.mm, { min: ROBOT.pinza.min, max: ROBOT.pinza.max },
        v => modifica(x => { x.mm = v; }))));
      box.append(fila(pulsante('Usa l\'apertura attuale', () => modifica(x => { x.mm = Math.round(st.pinza * 10) / 10; }))));
      break;
    case 'attesa':
      box.append(campo('Secondi', inputNumero(p.secondi, { min: 0.1, max: 600 }, v => modifica(x => { x.secondi = v; }))));
      break;
    case 'velocita':
      box.append(campo('Velocità %', inputNumero(p.valore, { min: 1, max: 100 }, v => modifica(x => { x.valore = v; }))));
      box.append(nota(`Vale per i movimenti che seguono. 100% = ${ROBOT.velocitaMax}°/s sul giunto che si muove di più.`));
      break;
    case 'ripeti':
      box.append(campo('Volte', inputNumero(p.volte, { min: 1, max: 10000 }, v => modifica(x => { x.volte = Math.round(v); }))));
      box.append(nota('Con il Ripeti scelto, i passi nuovi vanno dentro. Per spostarne uno: Dentro e Fuori.'));
      break;
    case 'commento': {
      const i = document.createElement('input');
      i.value = p.testo || '';
      i.addEventListener('change', () => modifica(x => { x.testo = i.value; }));
      box.append(campo('Testo', i));
      break;
    }
    case 'home':
      box.append(nota('Tutti i giunti a zero.'));
      break;
  }
  for (const e of st.esp.errori.filter(x => x.id === p.id)) box.append(nota(e.messaggio, true));
}

function disegnaPunti() {
  const box = $('#punti');
  box.textContent = '';
  $('#numeroPunti').textContent = st.prog.punti.length || '';
  if (!st.prog.punti.length) box.append(nota('I punti nascono con + PTP e + LIN, nella posizione attuale del robot.'));
  for (const pt of st.prog.punti) {
    const r = document.createElement('div');
    r.className = 'punto';
    const nome = document.createElement('span');
    nome.className = 'nome';
    nome.textContent = pt.nome;
    nome.title = 'Doppio clic per rinominare';
    if (pt.nome === st.puntoScelto) nome.style.color = 'var(--accento)';
    nome.addEventListener('dblclick', () => {
      const i = document.createElement('input');
      i.value = pt.nome;
      i.style.width = '72px';
      i.style.height = '24px';
      nome.replaceWith(i);
      i.focus();
      i.select();
      const fatto = () => { i.removeEventListener('blur', fatto); rinominaPunto(pt.nome, i.value); disegnaPunti(); };
      i.addEventListener('blur', fatto);
      i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = pt.nome; i.blur(); } });
    });
    const tcp = diretta(pt.q).tcp;
    const dove = document.createElement('span');
    dove.className = 'dove';
    dove.textContent = `X ${virgola(tcp[0], 0)} · Y ${virgola(tcp[1], 0)} · Z ${virgola(tcp[2], 0)}`;
    const usi = usiDelPunto(pt.nome);
    const vai = pulsante('Vai', () => {
      st.puntoScelto = pt.nome;
      st.q = pt.q.slice();
      st.pinza = pt.pinza ?? st.pinza;
      fermaSimulazione();
      mostraPosa();
      disegnaPunti();
    });
    const via = pulsante('Elimina', () => cambia(prog => { prog.punti = prog.punti.filter(x => x.nome !== pt.nome); }));
    via.disabled = usi > 0;
    via.title = usi ? `Usato in ${usi} passi` : '';
    r.append(nome, dove, vai, via);
    box.append(r);
  }
  scena?.mostraPunti(st.prog.punti.map(pt => ({ nome: pt.nome, p: diretta(pt.q).tcp })), st.puntoScelto);
}

function disegnaTesta() {
  const nome = $('#nomeProgramma');
  if (document.activeElement !== nome) nome.value = st.prog.nome;
  const file = st.percorso ? st.percorso.split('/').pop() : 'non salvato';
  $('#statoFile').textContent = file + (st.modificato ? ' · modificato' : '');
  const titolo = `${st.prog.nome}${st.modificato ? ' •' : ''} — Orbinel Studio`;
  document.title = titolo;
  ponte?.titolo(titolo, st.modificato);
}

function disegnaControllo() {
  const c = $('#controllo');
  const n = st.esp.errori.length;
  if (n) {
    c.className = 'male';
    c.textContent = `${n} ${n === 1 ? 'problema' : 'problemi'}: il file non si può esportare`;
  } else {
    c.className = '';
    c.textContent = `Pronto: ${st.esp.righe} righe, ${virgola(st.sim.durata)} s` +
      (st.sim.troncata ? ' (simulazione accorciata)' : '') +
      (st.esp.avvisi.length ? ` · ${st.esp.avvisi.length} avvisi` : '');
  }
  const lista = $('#problemi');
  if (!n && !st.esp.avvisi.length) lista.classList.add('nascosto');
  lista.textContent = '';
  const titolo = document.createElement('strong');
  titolo.textContent = n ? 'Da correggere prima di esportare' : 'Avvisi';
  lista.append(titolo);
  for (const e of [...st.esp.errori, ...st.esp.avvisi]) {
    const v = document.createElement('div');
    v.className = 'voce';
    const p = e.id && trova(e.id);
    v.textContent = (p ? `${TIPI[p.passo.tipo]} ${dettaglio(p.passo)}: ` : '') + e.messaggio;
    if (p) v.addEventListener('click', () => seleziona(e.id));
    lista.append(v);
  }
}

// ---------- robot nella vista ----------

function leggiOrientamento(fk) {
  const x = [fk.R[0][0], fk.R[1][0], fk.R[2][0]];
  const y = [fk.R[0][1], fk.R[1][1], fk.R[2][1]];
  let rad = [fk.tcp[0], fk.tcp[1], 0];
  if (Math.hypot(rad[0], rad[1]) < 1) rad = [Math.cos(st.q[0] * RAD), Math.sin(st.q[0] * RAD), 0];
  rad = V.unit(rad);
  const incl = Math.atan2(x[2], x[0] * rad[0] + x[1] * rad[1]) / RAD;
  const y0 = [-rad[1], rad[0], 0];
  const xx = [rad[0] * Math.cos(incl * RAD), rad[1] * Math.cos(incl * RAD), Math.sin(incl * RAD)];
  const z0 = V.cross(xx, y0);
  const rot = Math.atan2(V.dot(y, z0), V.dot(y, y0)) / RAD;
  return { incl, rot };
}

function mostraPosa() {
  if (!scena) return;
  scena.posa(st.q, st.pinza);
  const problemi = controlla(st.q, ROBOT.giunti);
  scena.segnala(problemi.length > 0);
  const n = $('#notaPosa');
  n.textContent = problemi.join(' · ');
  n.className = 'nota' + (problemi.length ? ' errore' : '');

  document.querySelectorAll('#giunti .giunto').forEach((g, i) => {
    const v = i < 6 ? st.q[i] : st.pinza;
    const [r, c] = g.querySelectorAll('input');
    r.value = v;
    if (document.activeElement !== c) c.value = Math.round(v * 10) / 10;
  });
  const fk = diretta(st.q);
  const { incl, rot } = leggiOrientamento(fk);
  const valori = { cx: fk.tcp[0], cy: fk.tcp[1], cz: fk.tcp[2], ci: incl, cr: rot };
  for (const [id, v] of Object.entries(valori)) {
    const i = $('#' + id);
    if (document.activeElement !== i) i.value = Math.round(v);
  }
}

function costruisciGiunti() {
  const box = $('#giunti');
  const voci = [...ROBOT.giunti.map(g => ({ nome: g.nome, min: g.min, max: g.max })),
    { nome: 'Pinza mm', min: ROBOT.pinza.min, max: ROBOT.pinza.max }];
  voci.forEach((g, i) => {
    const d = document.createElement('div');
    d.className = 'giunto';
    const l = document.createElement('label');
    l.textContent = g.nome.replace(' rollio pinza', ' rollio');
    l.title = g.nome;
    const r = document.createElement('input');
    r.type = 'range';
    r.min = g.min; r.max = g.max; r.step = 0.5;
    const c = document.createElement('input');
    c.type = 'number';
    c.min = g.min; c.max = g.max; c.step = 1;
    const imposta = v => {
      if (!Number.isFinite(v)) return;
      v = Math.min(g.max, Math.max(g.min, v));
      if (i < 6) st.q[i] = v; else st.pinza = v;
      fermaSimulazione();
      mostraPosa();
    };
    r.addEventListener('input', () => imposta(+r.value));
    c.addEventListener('change', () => imposta(numero(c.value)));
    d.append(l, r, c);
    box.append(d);
  });
}

// porta la pinza in `bersaglio` con l'orientamento R; ritorna false se non ci arriva
function vaiA(bersaglio, R) {
  const r = inversa(bersaglio, R, st.q, ROBOT.giunti);
  if (r.errore) { avviso(r.errore, true); return false; }
  st.q = r.q.map(arrotonda);
  fermaSimulazione();
  mostraPosa();
  return true;
}

function vaiDaiCampi() {
  const v = ['cx', 'cy', 'cz', 'ci', 'cr'].map(id => numero($('#' + id).value));
  if (v.some(x => !Number.isFinite(x))) return;
  const b = [v[0], v[1], v[2]];
  vaiA(b, orientamento(b, v[3], v[4], st.q[0]));
}

function jog(asse, verso) {
  const fk = diretta(st.q);
  const b = fk.tcp.slice();
  b[asse] += numero($('#passoJog').value) * verso;
  vaiA(b, fk.R);
}

// ---------- simulazione ----------

function posaDellaSimulazione() {
  const p = Orb.posaAl(st.sim, st.t, ROBOT);
  st.q = p.q;
  st.pinza = p.pinza;
  mostraPosa();
  const testo = st.esp.testo.split('\n');
  $('#rigaOrb').textContent = p.riga ? `${p.riga}  ${testo[p.riga - 1].trim()}` : '';
  evidenziaAttivo(p.riga ? st.esp.mappa[p.riga - 1] : null);
  aggiornaTempo();
}

function aggiornaTempo() {
  const tempo = $('#tempo');
  tempo.max = Math.max(st.sim.durata, 0.01);
  if (document.activeElement !== tempo) tempo.value = st.t;
  $('#tempoTesto').textContent = `${virgola(st.t)} / ${virgola(st.sim.durata)} s`;
}

let ultimoFotogramma = 0;
function ciclo(ora) {
  if (st.gioca) {
    const dt = Math.min(0.1, (ora - ultimoFotogramma) / 1000);
    st.t += dt;
    if (st.t >= st.sim.durata) { st.t = st.sim.durata; fermaSimulazione(); }
    posaDellaSimulazione();
  }
  ultimoFotogramma = ora;
  requestAnimationFrame(ciclo);
}

function avviaSimulazione() {
  if (!st.sim.segmenti.length) { avviso('Il programma non ha movimenti da simulare'); return; }
  if (st.t >= st.sim.durata - 0.01) st.t = 0;
  st.gioca = true;
  $('#bSimula').textContent = 'Pausa';
}

function fermaSimulazione() {
  st.gioca = false;
  $('#bSimula').textContent = 'Simula';
}

// ---------- scelta di un passo ----------

function seleziona(id, sposta = true) {
  st.scelto = id;
  const d = id && trova(id);
  if (d && (d.passo.tipo === 'ptp' || d.passo.tipo === 'lin')) st.puntoScelto = d.passo.punto;
  disegnaAlbero();
  disegnaProprieta();
  disegnaPunti();
  document.querySelector('.passo.scelto')?.scrollIntoView({ block: 'nearest' });
  if (!sposta || !d) return;
  // il robot va dove si trova alla fine di questo passo, la prima volta che lo esegue
  const righe = new Set();
  st.esp.mappa.forEach((x, i) => { if (x === id) righe.add(i + 1); });
  const segmenti = st.sim.segmenti;
  const k = segmenti.findIndex(x => righe.has(x.riga));
  if (k < 0) return;
  let fine = segmenti[k];
  for (let j = k + 1; j < segmenti.length && righe.has(segmenti[j].riga); j++) fine = segmenti[j];
  fermaSimulazione();
  st.t = fine.t0 + fine.durata;
  posaDellaSimulazione();
}

function righeVisibili() {
  return [...document.querySelectorAll('#albero .passo[data-id]')].map(e => e.dataset.id);
}

// ---------- file ----------

function salvaBozza() {
  try {
    localStorage.setItem('studio.bozza', JSON.stringify({ prog: st.prog, percorso: st.percorso, modificato: st.modificato }));
  } catch (e) { /* la bozza non è indispensabile */ }
}

function caricaProgramma(prog, percorso) {
  if (!prog || prog.formato !== 'orbinel-studio' || !Array.isArray(prog.passi) || !Array.isArray(prog.punti))
    throw new Error('non è un programma di Orbinel Studio');
  if (prog.robot !== ROBOT.modello) throw new Error(`è per il robot ${prog.robot}, che Studio non conosce ancora`);
  if (prog.versione > 1) throw new Error('è stato salvato con una versione più recente di Studio');
  st.prog = prog;
  st.percorso = percorso;
  st.modificato = false;
  st.indietro = [];
  st.avanti = [];
  st.scelto = null;
  st.t = 0;
  fermaSimulazione();
  aggiorna();
  if (scena) posaDellaSimulazione();
}

function nomeFile() {
  return (st.prog.nome || 'programma').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'programma';
}

const testoProgramma = () => JSON.stringify(st.prog, null, 2) + '\n';

function scarica(nome, testo) {                     // ripiego nel browser
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([testo], { type: 'text/plain' }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function salva(conNome = false) {
  if (!ponte) { scarica(nomeFile() + '.orbs', testoProgramma()); st.modificato = false; disegnaTesta(); return; }
  let percorso = st.percorso;
  if (!percorso || conNome) percorso = await ponte.scegliDoveSalvare(nomeFile() + '.orbs', 'orbs');
  if (!percorso) return;
  try {
    await ponte.scrivi(percorso, testoProgramma());
  } catch (e) {
    avviso(`Salvataggio non riuscito: ${e.message}`, true);
    return;
  }
  st.percorso = percorso;
  st.modificato = false;
  disegnaTesta();
  salvaBozza();
  avviso('Salvato');
}

async function apri() {
  if (st.modificato && !confirm('Ci sono modifiche non salvate. Aprire un altro programma e perderle?')) return;
  if (!ponte) { $('#fileApri').click(); return; }
  const r = await ponte.apri();
  if (!r) return;
  try { caricaProgramma(JSON.parse(r.testo), r.percorso); } catch (e) { avviso(`Non riesco ad aprire il file: ${e.message}`, true); }
}

function nuovo() {
  if (st.modificato && !confirm('Ci sono modifiche non salvate. Iniziare un programma nuovo e perderle?')) return;
  caricaProgramma(programmaNuovo(), null);
  st.q = ROBOT.home.slice();
  mostraPosa();
}

async function esporta() {
  if (st.esp.errori.length) {
    $('#problemi').classList.remove('nascosto');
    avviso('Prima di esportare vanno corretti i problemi nell\'elenco', true);
    return;
  }
  if (!ponte) { scarica(nomeFile() + '.orb', st.esp.testo); return; }
  const percorso = await ponte.scegliDoveSalvare(nomeFile() + '.orb', 'orb');
  if (!percorso) return;
  try {
    await ponte.scrivi(percorso, st.esp.testo);
  } catch (e) {
    avviso(`Esportazione non riuscita: ${e.message}`, true);
    return;
  }
  avviso(`Esportato ${percorso.split('/').pop()}: ${st.esp.righe} righe. Mandalo al tablet e caricalo sul robot.`);
}

let timerAvviso = 0;
function avviso(testo, male = false) {
  const a = $('#avviso');
  a.textContent = testo;
  a.className = male ? 'male' : '';
  clearTimeout(timerAvviso);
  timerAvviso = setTimeout(() => a.classList.add('nascosto'), male ? 6000 : 3000);
}

// ---------- comandi e tastiera ----------

const inCampo = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName) &&
  document.activeElement.type !== 'range';

const COMANDI = {
  nuovo, apri, salva: () => salva(false), salvaCome: () => salva(true), esporta,
  annulla: () => (inCampo() ? document.execCommand('undo') : annulla()),
  ripristina: () => (inCampo() ? document.execCommand('redo') : ripristina()),
  simula: () => (st.gioca ? fermaSimulazione() : avviaSimulazione()),
};

function tasti(e) {
  const cmd = e.metaKey || e.ctrlKey;
  if (inCampo()) {
    if (e.key === 'Escape' || e.key === 'Enter') document.activeElement.blur();
    return;
  }
  if (cmd && !ponte) {                               // in Electron questi arrivano dal menu
    const k = e.key.toLowerCase();
    const mappa = { z: e.shiftKey ? 'ripristina' : 'annulla', s: e.shiftKey ? 'salvaCome' : 'salva', o: 'apri', e: 'esporta' };
    if (mappa[k]) { e.preventDefault(); COMANDI[mappa[k]](); return; }
  }
  if (cmd && e.key.toLowerCase() === 'd') { e.preventDefault(); duplica(); return; }
  if (cmd) return;
  if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); elimina(); return; }
  if (e.key === ' ') { e.preventDefault(); COMANDI.simula(); return; }
  if (e.key === 'Tab') { e.preventDefault(); if (e.shiftKey) fuori(); else dentro(); return; }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    const verso = e.key === 'ArrowUp' ? -1 : 1;
    if (e.altKey) { sposta(verso); return; }
    const righe = righeVisibili();
    const i = righe.indexOf(st.scelto);
    const j = i < 0 ? 0 : Math.min(righe.length - 1, Math.max(0, i + verso));
    if (righe[j]) seleziona(righe[j]);
  }
}

// ---------- avvio ----------

async function avvia() {
  $('#nomeRobot').textContent = ROBOT.nome;
  costruisciGiunti();

  document.querySelectorAll('#aggiungi [data-nuovo]').forEach(b => b.addEventListener('click', () => aggiungiPasso(b.dataset.nuovo)));
  $('#bSu').onclick = () => sposta(-1);
  $('#bGiu').onclick = () => sposta(1);
  $('#bDentro').onclick = dentro;
  $('#bFuori').onclick = fuori;
  $('#bDuplica').onclick = duplica;
  $('#bElimina').onclick = elimina;
  $('#albero').addEventListener('click', e => {
    const r = e.target.closest('.passo[data-id]');
    if (r) seleziona(r.dataset.id);
  });
  $('#bNuovo').onclick = nuovo;
  $('#bApri').onclick = apri;
  $('#bSalva').onclick = () => salva(false);
  $('#bEsporta').onclick = esporta;
  $('#bHome').onclick = () => { st.q = ROBOT.home.slice(); fermaSimulazione(); mostraPosa(); };
  $('#bVai').onclick = vaiDaiCampi;
  ['cx', 'cy', 'cz', 'ci', 'cr'].forEach(id => $('#' + id).addEventListener('keydown', e => { if (e.key === 'Enter') vaiDaiCampi(); }));
  document.querySelectorAll('[data-jog]').forEach(b => b.addEventListener('click', () => {
    const [asse, verso] = b.dataset.jog.split(',').map(Number);
    jog(asse, verso);
  }));
  $('#bSimula').onclick = COMANDI.simula;
  $('#tempo').addEventListener('input', () => { fermaSimulazione(); st.t = +$('#tempo').value; posaDellaSimulazione(); });
  $('#cPercorso').addEventListener('change', disegnaPercorso);
  $('#controllo').addEventListener('click', () => $('#problemi').classList.toggle('nascosto'));
  $('#nomeProgramma').addEventListener('change', e => {
    const v = e.target.value.trim().replace(/\s+/g, '-').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 35) || 'programma';
    cambia(prog => { prog.nome = v; });
  });
  addEventListener('keydown', tasti);
  ponte?.suComando(c => COMANDI[c]?.());

  if (!ponte) {                                      // ripiego nel browser per Apri
    const f = Object.assign(document.createElement('input'), { type: 'file', id: 'fileApri', accept: '.orbs,application/json' });
    f.className = 'nascosto';
    f.addEventListener('change', async () => {
      const file = f.files[0];
      f.value = '';
      if (!file) return;
      try { caricaProgramma(JSON.parse(await file.text()), null); } catch (e) { avviso(`Non riesco ad aprire il file: ${e.message}`, true); }
    });
    document.body.append(f);
  }

  // programma: la bozza dell'ultima sessione, se c'è
  let bozza = null;
  try { bozza = JSON.parse(localStorage.getItem('studio.bozza') || 'null'); } catch (e) { bozza = null; }
  try {
    caricaProgramma(bozza ? bozza.prog : programmaNuovo(), bozza ? bozza.percorso : null);
    if (bozza && bozza.modificato) { st.modificato = true; disegnaTesta(); }
  } catch (e) {
    caricaProgramma(programmaNuovo(), null);
  }

  scena = new Scena($('#vista3d'));
  document.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => scena.vista(b.dataset.vista)));
  scena.suPunto = (s, anteprima) => {
    if (!s || !s.punto) { scena.mostraBersaglio(null); return; }
    const b = s.tipo === 'piano' ? [s.punto[0], s.punto[1], s.punto[2] + 20] : s.punto;
    const incl = numero($('#ci').value), rot = numero($('#cr').value);
    const R = orientamento(b, Number.isFinite(incl) ? incl : -90, Number.isFinite(rot) ? rot : 0, st.q[0]);
    if (anteprima) { scena.mostraBersaglio(b, !inversa(b, R, st.q, ROBOT.giunti).errore); return; }
    scena.mostraBersaglio(null);
    vaiA(b, R);
  };
  try {
    await scena.carica();
  } catch (e) {
    $('#caricamento').textContent = `Non riesco a caricare il robot: ${e.message}`;
    return;
  }
  $('#caricamento').remove();
  aggiorna();
  mostraPosa();
  requestAnimationFrame(ciclo);
}

avvia();

// Dal programma di Studio al file .orb, e simulazione del file .orb.
// Formato: Orbinel/docs/controller-kheiron.md. La simulazione legge il file esportato, non il
// programma: quello che si vede è quello che farà il robot, con gli stessi tempi del firmware.
'use strict';

const Orb = (() => {
  const LIMITE_RIGHE = 10000;
  const LIMITE_BYTE = 256 * 1024;
  const MAX_RIPETI = 4;
  const PASSO_LIN_MM = 5;            // un movimento lineare diventa tanti PTP distanti al massimo così
  const PASSO_LIN_GRADI = 3;         // ... e che ruotano la pinza al massimo così
  const SALTO_MAX = 25;              // gradi di un giunto in un solo tratto lineare: oltre, è una singolarità

  const num = x => {
    const s = (Math.round(x * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
    return s === '-0' ? '0' : s;
  };

  // --- quaternioni, per interpolare l'orientamento della pinza ---
  function quat(R) {                 // R: matrice 3x3 a righe
    const t = R[0][0] + R[1][1] + R[2][2];
    let w, x, y, z;
    if (t > 0) {
      const s = Math.sqrt(t + 1) * 2;
      w = s / 4; x = (R[2][1] - R[1][2]) / s; y = (R[0][2] - R[2][0]) / s; z = (R[1][0] - R[0][1]) / s;
    } else if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) {
      const s = Math.sqrt(1 + R[0][0] - R[1][1] - R[2][2]) * 2;
      w = (R[2][1] - R[1][2]) / s; x = s / 4; y = (R[0][1] + R[1][0]) / s; z = (R[0][2] + R[2][0]) / s;
    } else if (R[1][1] > R[2][2]) {
      const s = Math.sqrt(1 + R[1][1] - R[0][0] - R[2][2]) * 2;
      w = (R[0][2] - R[2][0]) / s; x = (R[0][1] + R[1][0]) / s; y = s / 4; z = (R[1][2] + R[2][1]) / s;
    } else {
      const s = Math.sqrt(1 + R[2][2] - R[0][0] - R[1][1]) * 2;
      w = (R[1][0] - R[0][1]) / s; x = (R[0][2] + R[2][0]) / s; y = (R[1][2] + R[2][1]) / s; z = s / 4;
    }
    return [w, x, y, z];
  }
  function slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(v => -v); d = -d; }
    if (d > 0.9995) {
      const r = a.map((v, i) => v + (b[i] - v) * t);
      const n = Math.hypot(...r);
      return r.map(v => v / n);
    }
    const th = Math.acos(d), s = Math.sin(th);
    const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
    return a.map((v, i) => v * ka + b[i] * kb);
  }
  function matrice([w, x, y, z]) {
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
      [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
      [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ];
  }
  const angolo = (a, b) => {
    const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
    return 2 * Math.acos(d) / RAD;
  };

  // primo movimento di un elenco di passi, cercando anche dentro i Ripeti
  function primoMovimento(passi) {
    for (const p of passi) {
      if (['ptp', 'lin', 'home'].includes(p.tipo)) return p;
      if (p.tipo === 'ripeti') { const m = primoMovimento(p.passi); if (m) return m; }
    }
    return null;
  }

  // Ritorna il testo del file, la riga -> id del passo che l'ha generata, gli errori (che
  // bloccano l'esportazione) e gli avvisi.
  function esporta(prog, robot) {
    const righe = [], mappa = [], errori = [], avvisi = [];
    const punti = new Map(prog.punti.map(p => [p.nome, p]));
    const riga = (t, id = null) => { righe.push(t); mappa.push(id); };
    const errore = (passo, m) => errori.push({ id: passo ? passo.id : null, messaggio: m });
    const data = new Date();
    const oggi = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;

    riga('ORB 1');
    riga('ROBOT ' + robot.modello);
    riga(`; ${prog.nome} · Orbinel Studio · ${oggi}`);
    riga('');

    let q = null;                    // posa dopo l'ultimo movimento (null = non nota)
    let profondita = 0;
    const vel = p => (p.v ? ' V' + num(p.v) : '');
    const dentro = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;

    const posaValida = (passo, qq, chi) => {
      const problemi = controlla(qq, robot.giunti);
      if (problemi.length) { errore(passo, `${chi}: ${problemi.join('; ')}`); return false; }
      return true;
    };

    function emetti(passi) {
      for (const p of passi) {
        switch (p.tipo) {
          case 'commento':
            riga('; ' + String(p.testo || '').replace(/[\r\n]+/g, ' '), p.id);
            break;
          case 'velocita':
            if (!dentro(p.valore, 1, 100)) { errore(p, 'la velocità va da 1 a 100'); break; }
            riga('SPEED ' + num(p.valore), p.id);
            break;
          case 'home':
            riga('HOME', p.id);
            q = robot.home.slice();
            break;
          case 'pinza':
            if (!dentro(p.mm, robot.pinza.min, robot.pinza.max)) {
              errore(p, `la pinza va da ${robot.pinza.min} a ${robot.pinza.max} mm`);
              break;
            }
            riga('GRIP ' + num(p.mm), p.id);
            break;
          case 'attesa':
            if (!dentro(p.secondi, 0.1, 600)) { errore(p, 'l\'attesa va da 0,1 a 600 secondi'); break; }
            riga('WAIT ' + num(p.secondi), p.id);
            break;
          case 'ptp': {
            if (p.v && !dentro(p.v, 1, 100)) { errore(p, 'la velocità va da 1 a 100'); break; }
            const pt = punti.get(p.punto);
            if (!pt) { errore(p, `il punto ${p.punto || '?'} non esiste`); break; }
            if (!posaValida(p, pt.q, pt.nome)) break;
            riga('PTP ' + pt.q.map(num).join(' ') + vel(p), p.id);
            q = pt.q.slice();
            break;
          }
          case 'lin': {
            if (p.v && !dentro(p.v, 1, 100)) { errore(p, 'la velocità va da 1 a 100'); break; }
            const pt = punti.get(p.punto);
            if (!pt) { errore(p, `il punto ${p.punto || '?'} non esiste`); break; }
            if (!posaValida(p, pt.q, pt.nome)) break;
            if (!q) {
              errore(p, 'prima di un movimento lineare il robot deve essere in una posizione nota: metti prima un PTP o una Home');
              q = pt.q.slice();
              break;
            }
            const a = diretta(q), b = diretta(pt.q);
            const qa = quat(a.R), qb = quat(b.R);
            const distanza = V.norm(V.sub(b.tcp, a.tcp));
            const n = Math.max(1, Math.ceil(distanza / PASSO_LIN_MM), Math.ceil(angolo(qa, qb) / PASSO_LIN_GRADI));
            const testa = righe.length;
            riga(`; LIN verso ${pt.nome}: ${n} tratti`, p.id);
            let prec = q, ok = true;
            for (let i = 1; i <= n && ok; i++) {
              const t = i / n, percento = Math.round(t * 100);
              let qq;
              if (i === n) {
                qq = pt.q;
              } else {
                const pos = V.add(a.tcp, V.scale(V.sub(b.tcp, a.tcp), t));
                const r = inversa(pos, matrice(slerp(qa, qb, t)), prec, robot.giunti);
                if (r.errore) { errore(p, `LIN verso ${pt.nome}: al ${percento}% del percorso il robot non ci arriva`); ok = false; break; }
                qq = r.q;
                const problemi = controlla(qq, robot.giunti);
                if (problemi.length) { errore(p, `LIN verso ${pt.nome}, al ${percento}% del percorso: ${problemi[0]}`); ok = false; break; }
              }
              if (qq.some((v, j) => Math.abs(v - prec[j]) > SALTO_MAX)) {
                errore(p, `LIN verso ${pt.nome}: al ${percento}% del percorso il polso dovrebbe girare di colpo (singolarità). Usa un PTP o sposta il punto`);
                ok = false;
                break;
              }
              riga('PTP ' + qq.map(num).join(' ') + vel(p), p.id);
              prec = qq;
            }
            if (!ok) { righe.length = testa; mappa.length = testa; }
            q = pt.q.slice();
            break;
          }
          case 'ripeti': {
            if (!Number.isInteger(p.volte) || p.volte < 1 || p.volte > 10000) {
              errore(p, 'le ripetizioni vanno da 1 a 10.000');
              break;
            }
            if (profondita >= MAX_RIPETI) { errore(p, `troppi Ripeti uno dentro l'altro (massimo ${MAX_RIPETI})`); break; }
            if (!p.passi.length) { avvisi.push({ id: p.id, messaggio: 'Ripeti vuoto: non fa niente' }); break; }
            const primo = primoMovimento(p.passi);
            if (primo && primo.tipo === 'lin' && p.volte > 1)
              errore(primo, 'il primo movimento di un Ripeti non può essere lineare: a ogni giro il robot parte da un punto diverso. Metti prima un PTP');
            riga('LOOP ' + p.volte, p.id);
            profondita++;
            emetti(p.passi);
            profondita--;
            riga('ENDLOOP', p.id);
            break;
          }
          default:
            errore(p, `passo sconosciuto: ${p.tipo}`);
        }
      }
    }

    emetti(prog.passi);
    riga('END');
    const testo = righe.join('\n') + '\n';
    if (righe.length > LIMITE_RIGHE)
      errore(null, `il file avrebbe ${righe.length} righe e il robot ne accetta 10.000: accorcia i movimenti lineari o usa più PTP`);
    const byte = new TextEncoder().encode(testo).length;
    if (byte > LIMITE_BYTE) errore(null, `il file sarebbe di ${Math.ceil(byte / 1024)} KB e il robot ne accetta 256`);
    return { testo, mappa, errori, avvisi, righe: righe.length };
  }

  // --- simulazione ---
  // Segmenti nel tempo: { riga, t0, durata, qDa, qA, pDa, pA }. Il robot parte da Home con la pinza
  // del disegno; tempi come nel firmware (PTP sincronizzato, velocità in % del massimo).
  const MAX_SEGMENTI = 20000;

  function simula(testo, robot) {
    const istruzioni = [];
    testo.split('\n').forEach((t, i) => {
      const parole = t.split(';')[0].trim().split(/\s+/).filter(Boolean);
      if (parole.length) istruzioni.push({ riga: i + 1, k: parole[0], a: parole.slice(1) });
    });
    const segmenti = [];
    let t = 0, q = robot.home.slice(), pinza = robot.pinza.disegno, v = robot.velocitaIniziale;
    const pila = [];
    let i = 0;
    const moto = (riga, a, percento) => {
      const corsa = Math.max(...a.map((x, j) => Math.abs(x - q[j])));
      const durata = Math.max(0.15, corsa / (robot.velocitaMax * percento / 100));
      segmenti.push({ riga, t0: t, durata, qDa: q, qA: a, pDa: pinza, pA: pinza });
      t += durata;
      q = a;
    };
    while (i < istruzioni.length && segmenti.length < MAX_SEGMENTI) {
      const s = istruzioni[i];
      switch (s.k) {
        case 'SPEED': v = +s.a[0]; break;
        case 'PTP': {
          const valori = s.a.filter(x => x[0] !== 'V').map(Number);
          const vv = s.a.find(x => x[0] === 'V');
          moto(s.riga, valori, vv ? +vv.slice(1) : v);
          break;
        }
        case 'HOME': moto(s.riga, robot.home.slice(), v); break;
        case 'GRIP': {
          const mm = +s.a[0];
          const passi = Math.abs(mm - pinza) * robot.pinzaPassiMm;
          const durata = Math.max(0.1, passi / Math.max(50, robot.pinzaVelocitaMax * v / 100));
          segmenti.push({ riga: s.riga, t0: t, durata, qDa: q, qA: q, pDa: pinza, pA: mm });
          t += durata;
          pinza = mm;
          break;
        }
        case 'WAIT':
          segmenti.push({ riga: s.riga, t0: t, durata: +s.a[0], qDa: q, qA: q, pDa: pinza, pA: pinza });
          t += +s.a[0];
          break;
        case 'LOOP': pila.push({ inizio: i + 1, restanti: +s.a[0] - 1 }); break;
        case 'ENDLOOP': {
          const g = pila[pila.length - 1];
          if (g && g.restanti > 0) { g.restanti--; i = g.inizio; continue; }
          pila.pop();
          break;
        }
        case 'END': i = istruzioni.length; continue;
      }
      i++;
    }
    return { segmenti, durata: t, troncata: segmenti.length >= MAX_SEGMENTI };
  }

  // posa al tempo t: { q, pinza, riga }
  function posaAl(sim, t, robot) {
    const s = sim.segmenti;
    if (!s.length) return { q: robot.home.slice(), pinza: robot.pinza.disegno, riga: 0 };
    let a = 0, b = s.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (s[m].t0 <= t) a = m; else b = m - 1;
    }
    const g = s[a];
    const k = g.durata > 0 ? Math.min(1, Math.max(0, (t - g.t0) / g.durata)) : 1;
    const liscio = k * k * (3 - 2 * k);            // accelera e frena, come i servo
    return {
      q: g.qDa.map((v, j) => v + (g.qA[j] - v) * liscio),
      pinza: g.pDa + (g.pA - g.pDa) * liscio,
      riga: g.riga,
    };
  }

  return { esporta, simula, posaAl, num };
})();

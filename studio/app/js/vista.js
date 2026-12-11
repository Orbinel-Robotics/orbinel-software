// Aggiunte di Studio alla scena di Motion: percorso della pinza e punti del programma.
'use strict';

Scena.prototype.mostraPercorso = function (punti) {
  if (!this.percorso) {
    this.percorso = new THREE.Line(new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.75 }));
    this.scena.add(this.percorso);
  }
  this.percorso.geometry.dispose();
  this.percorso.geometry = new THREE.BufferGeometry().setFromPoints((punti || []).map(p => new THREE.Vector3(...p)));
  this.percorso.visible = !!(punti && punti.length > 1);
};

// punti: [{ nome, p: [x, y, z] }], scelto: nome del punto evidenziato
Scena.prototype.mostraPunti = function (punti, scelto) {
  if (!this.gruppoPunti) {
    this.gruppoPunti = new THREE.Group();
    this.scena.add(this.gruppoPunti);
    this.etichette = new Map();
  }
  const g = this.gruppoPunti;
  while (g.children.length) g.remove(g.children[0]);
  for (const { nome, p } of punti) {
    const evidente = nome === scelto;
    const pallino = new THREE.Mesh(new THREE.SphereGeometry(evidente ? 5 : 3.5, 16, 12),
      new THREE.MeshBasicMaterial({ color: evidente ? 0xff8a3d : 0xd8dde4 }));
    pallino.position.set(...p);
    g.add(pallino);
    const etichetta = this.etichettaPunto(nome, evidente);
    etichetta.position.set(p[0], p[1], p[2] + 16);
    g.add(etichetta);
  }
};

Scena.prototype.etichettaPunto = function (testo, evidente) {
  const chiave = testo + (evidente ? '*' : '');
  let materiale = this.etichette.get(chiave);
  if (!materiale) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 48;
    const x = c.getContext('2d');
    x.font = '600 28px -apple-system, system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = evidente ? '#ff8a3d' : '#d8dde4';
    x.fillText(testo, 64, 24);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    materiale = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    this.etichette.set(chiave, materiale);
  }
  const s = new THREE.Sprite(materiale);
  s.scale.set(40, 15, 1);
  s.renderOrder = 10;
  return s;
};

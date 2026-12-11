// Definizione del robot Kheiron per Orbinel Studio.
// Geometria e pezzi: gli stessi di Orbinel Motion (motion/js/robot.js).
// Limiti, velocità e pinza: gli stessi del firmware (Robot Arm/firmware/kheiron/config.h).
// Se cambia uno dei due, va cambiato anche qui.
'use strict';

window.ROBOTI = window.ROBOTI || {};

ROBOTI['kheiron-6'] = {
  modello: 'kheiron-6',                  // va nella riga ROBOT del file .orb
  nome: 'Kheiron',
  cartella: 'robot/kheiron-6/stl',
  d1: 125, a2: 130, d4: 130,
  polso: [130, 0, 255],
  tcp: [287, 0, 275],

  giunti: [
    { nome: 'J1 base',         asse: [0, 0, 1], origine: [0, 0, 80],    min: -150, max: 150, link: 'torretta' },
    { nome: 'J2 spalla',       asse: [0, 1, 0], origine: [0, 0, 125],   min: -100, max: 100, link: 'braccio' },
    { nome: 'J3 gomito',       asse: [0, 1, 0], origine: [0, 0, 255],   min: -120, max: 45,  link: 'avambraccio' },
    { nome: 'J4 rollio',       asse: [1, 0, 0], origine: [76, 0, 255],  min: -170, max: 170, link: 'polsoA' },
    { nome: 'J5 polso',        asse: [0, 1, 0], origine: [130, 0, 255], min: -95,  max: 95,  link: 'polsoB' },
    { nome: 'J6 rollio pinza', asse: [1, 0, 0], origine: [196, 0, 255], min: -170, max: 170, link: 'utensile' },
  ],
  pinza: { corsa: 20, disegno: 12, min: 0, max: 20 },   // mm per dito, come GRIP nel file .orb

  // per la simulazione dei tempi, come il firmware
  velocitaMax: 60,                       // °/s del giunto che si muove di più, a velocità 100
  velocitaIniziale: 50,                  // se il programma non dice SPEED
  pinzaPassiMm: (2700 - 2048) / 20,      // passi del servo della pinza per mm
  pinzaVelocitaMax: 800,                 // passi/s della pinza a velocità 100
  home: [0, 0, 0, 0, 0, 0],

  link: {
    base:        { pezzi: ['base', 'base_fondo'], servo: [0] },
    torretta:    { pezzi: ['torretta_j2'], servo: [1, 2] },
    braccio:     { pezzi: ['braccio'], servo: [3] },
    avambraccio: { pezzi: ['avambraccio'], servo: [4] },
    polsoA:      { pezzi: ['polso_a'], servo: [5] },
    polsoB:      { pezzi: ['polso_b'], servo: [6] },
    utensile:    { pezzi: ['flangia', 'pinza_palmo', 'pinza_coperchio', 'pinza_pignone'], servo: [7] },
  },
  dita: { sx: 'pinza_dito_sx', dx: 'pinza_dito_dx' },
  servoPose: [
    [12.5, 0, 61.3, -1, 0, 0, 0, -1, 0, 0, 0, 1],
    [0, 25, 112.5, 0, 0, 1, 1, 0, 0, 0, 1, 0],
    [0, -25, 112.5, 0, 0, 1, -1, 0, 0, 0, -1, 0],
    [0, 0, 242.5, 0, 0, 1, 1, 0, 0, 0, 1, 0],
    [57.7, 0, 267.5, 0, 0, -1, 0, 1, 0, 1, 0, 0],
    [117.5, 0, 255, 1, 0, 0, 0, 0, -1, 0, 1, 0],
    [177.3, 0, 267.5, 0, 0, -1, 0, 1, 0, 1, 0, 0],
    [233.7, 0, 255, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  ],
};

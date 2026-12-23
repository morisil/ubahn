import * as THREE from 'three';
import { Game } from './game.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1;
const game = new Game(renderer, canvas);
window.game = game;
game.init().then(() => { window.ready = true; }).catch(e => { console.error(e.stack ?? e); window.failed = true; document.getElementById('start').textContent = String(e.message ?? e); });

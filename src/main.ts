import { Game } from './app';
import { setAnnouncer } from './audio/sfx';
import './style.css';

setAnnouncer(localStorage.getItem('lp2.announcer') !== '0');
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const game = new Game(canvas);
game.boot();

// The font ships with the app (latin letters only), so it shows with no signal and loads no outside site.
import './fonts.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './app.js';

registerSW({ immediate: true });
start();

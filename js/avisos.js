// Novedades y aviso de versión nueva (v15). Usa la pieza común js/avisos-version.js, que es una copia exacta
// de Vault_Proyectos/Comun/ (no se edita aquí) y se carga antes en index.html.
import { VERSION, NOVEDADES } from '../data/novedades.js';

// Quien ya tenía progreso, partida o ajustes guardados viene de una versión anterior.
const CLAVES = ['villarrio-progress', 'disaster-partida', 'disaster-ajustes'];
const usuarioPrevio = () => { try { return CLAVES.some(k => localStorage.getItem(k)); } catch (e) { return false; } };

if (window.AvisosVersion) window.AvisosVersion.iniciar({app: 'disaster', nombre: 'Disaster', version: VERSION, novedades: NOVEDADES, usuarioPrevio});

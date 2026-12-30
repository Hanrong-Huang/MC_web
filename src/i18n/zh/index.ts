// Simplified Chinese, in one file per part of the game.
import ui from './ui';
import things from './things';
import play from './play';
import net from './net';
import rifts from './rifts';
import pets from './pets';
import nether from './nether';

const zh: Record<string, string> = { ...things, ...play, ...net, ...rifts, ...pets, ...nether, ...ui };
export default zh;

// Simplified Chinese, in one file per part of the game.
import ui from './ui';
import things from './things';
import play from './play';
import net from './net';
import bench from './bench';

const zh: Record<string, string> = { ...things, ...play, ...net, ...bench, ...ui };
export default zh;

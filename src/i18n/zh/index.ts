// Simplified Chinese, in one file per part of the game.
import ui from './ui';
import things from './things';
import play from './play';
import net from './net';
import rifts from './rifts';
import pets from './pets';
import nether from './nether';
import bench from './bench';
import home from './home';
import giant from './giant';
import clock from './clock';
import city from './city';
import ink from './ink';
import patch from './patch';
import almanac from './almanac';
import echoes from './echoes';
import folk from './folk';
import deep from './deep';
import cards from './cards';

const zh: Record<string, string> = { ...things, ...play, ...net, ...rifts, ...pets, ...nether, ...bench, ...home, ...giant, ...clock, ...city, ...ink, ...patch, ...folk, ...deep, ...cards, ...echoes, ...almanac, ...ui };
export default zh;

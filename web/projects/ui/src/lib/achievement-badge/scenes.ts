import { GRID, SPRITE_WIDTH, type Hat } from '@token-derby/shared';
import { FACE_ROWS } from '../horse-face/horse-face';

// Pixel-art scenes for achievement badges, ported from the approved art reference.
// Each scene draws on a 76x76 grid; the ring painter clips it to a circle.

export type Palette = Readonly<Record<string, string>>;
type PaletteFn = (ch: string) => string | undefined;
type PutOptions = { flip?: boolean; scale?: number };

export const SCENE_SIZE = 76;

// Palettes, props and icons, verbatim from the art reference.
const P: Palette = { G: '#FFD700', D: '#b8860b', W: '#ffffff', K: '#2b2b2b', R: '#e53935', r: '#8e1b1b', Y: '#ffeb3b', O: '#ff8f00', p: '#f48fb1', L: '#81d4fa', N: '#1e88e5', n: '#0d47a1', V: '#43a047', v: '#9ccc65', A: '#b0bec5', a: '#78909c', C: '#a0522d', c: '#deb887', U: '#8e24aa', u: '#ce93d8', Z: '#eceff1', Q: '#26c6da', F: '#ff5722', E: '#111111', M: '#f5e9d3', B: '#8B4513', s: '#c0392b' };

const C16: Palette = { B: '#8B4513', M: '#f5e9d3', E: '#111111', S: '#c0392b', T: '#5a2d0c', H: '#1F1108', G: '#FFD700', D: '#b8860b', W: '#ffffff', K: '#2b2b2b', R: '#e53935', r: '#8e1b1b', Y: '#ffeb3b', O: '#ff8f00', P: '#f48fb1', L: '#81d4fa', N: '#1e88e5', V: '#43a047', v: '#9ccc65', A: '#b0bec5', a: '#78909c', C: '#a0522d', c: '#deb887', U: '#8e24aa', u: '#ce93d8', Z: '#eceff1', Q: '#26c6da', F: '#ff5722', X: '#d8f3f0' };

const HORSES: Record<string, Palette> = {
  brown: { B: '#8B4513', M: '#f5e9d3', T: '#f5e9d3', S: '#c0392b', H: '#1F1108', E: '#111' },
  grey: { B: '#9e9e9e', M: '#424242', T: '#424242', S: '#1e88e5', H: '#1F1108', E: '#111' },
  black: { B: '#3b3b3b', M: '#d7ccc8', T: '#d7ccc8', S: '#43a047', H: '#111', E: '#eee' },
  white: { B: '#eeeeee', M: '#bcaaa4', T: '#bcaaa4', S: '#8e24aa', H: '#5d4037', E: '#111' },
  gold: { B: '#d4a017', M: '#fff3c4', T: '#fff3c4', S: '#1e88e5', H: '#5d4037', E: '#111' },
  ghost: { B: '#cfe8e6', M: '#ffffff', T: '#ffffff', S: '#cfe8e6', H: '#a7c7c4', E: '#1d2540' },
  glass: { B: '#bfe6ff', M: '#ffffff', T: '#ffffff', S: '#8fd0ff', H: '#7fb8e0', E: '#1d3a5a' },
  shadow: { B: '#7fa6d6', M: '#7fa6d6', T: '#7fa6d6', S: '#7fa6d6', H: '#7fa6d6', E: '#7fa6d6' },
};

const PR: Record<string, readonly string[]> = {
  trophy: ['GGGGGGGG', 'GGGGGGGG', 'G.GGGG.G', '.GGGGGG.', '..GGGG..', '...GG...', '...GG...', '..CCCC..'],
  star: ['...G...', '..GGG..', 'GGGGGGG', '.GGGGG.', '.GG.GG.'],
  stopwatch: ['...RR...', '.WWWWWW.', 'WWWEWWWW', 'WWWEWWWW', 'WWWEEWWW', 'WWWWWWWW', '.WWWWWW.'],
  bolt: ['...YY', '..YY.', '.YYYY', '...Y.', '..Y..', '.Y...'],
  rosette1: ['.NNNN.', 'NNWWNN', 'NWEWWN', 'NWEWWN', 'NNWWNN', '.NNNN.', '.N..N.', 'N....N'],
  rosette2: ['.AAAA.', 'AAWWAA', 'AWEEWA', 'AWWEWA', 'AAEEAA', '.AAAA.', '.A..A.', 'A....A'],
  arrowUp: ['..VV..', '.VVVV.', 'VVVVVV', '..VV..', '..VV..', '..VV..'],
  hourglass: ['cccccc', '.WYYW.', '..WW..', '..YY..', '.WYYW.', 'cccccc'],
  bugle: ['.........GG', 'GG......GGG', 'GGGGGGGGGGG', 'GG..G...GGG', '...GGGGG.GG'],
  pennant: ['RRRRR', 'RRRR.', 'RRR..', 'RR...'],
  camera: ['.aaa.....', 'AAAAAAAAA', 'AAaaaaAAA', 'AaaLLaaRA', 'AaLWLaAAA', 'AaaLLaAAA', 'AAaaaaAAA', 'AAAAAAAAA'],
  flash: ['W...W...W', '.W..W..W.', '..W.W.W..', 'WWWWWWWWW', '..W.W.W..', '.W..W..W.', 'W...W...W'],
  checker: ['WKWKWKWKWKWKWKWKWK', 'KWKWKWKWKWKWKWKWKW', 'WKWKWKWKWKWKWKWKWK'],
  ladder: ['C....C', 'CGGGGC', 'C....C', 'CccccC', 'C....C', 'CccccC', 'C....C', 'CccccC', 'C....C', 'CccccC', 'C....C', 'CccccC', 'C....C'],
  wing: ['........WWW', '......WWWWW', '..WW.WWWWWW', '.WWWWWWWWW.', 'WWWWWWWWWA.', '.AAWWWWWA..', '...AAAAA...'],
  bouquet: ['.p.u.p.', 'ppuupup', '.puppu.', '..VVV..', '..WWW..', '...V...'],
  spoon: ['.....ccc', '....ccccC', '....cccCC', '.....CCC.', '....CC...', '...CC....', '..CC.....', '.CC......', 'CC.......'],
  claw: ['...aa...', '...aa...', '...aa...', '.AAAAAA.', 'AA....AA', 'A......A', 'A......A', 'AA....AA'],
  calendar: ['.K..K..K.', 'RRRRRRRRR', 'RRRRRRRRR', 'WWWWWWWWW', 'WAWAWAGWG', 'WWWWWWWWW', 'WAWAWAGWG', 'WWWWWWWWW', 'WAWAWAGWG', 'WWWWWWWWW'],
  snail: ['.......aaa', '.......aaa', '......aaaaa', '.uuuu...MM.', 'uUUUuu..MM.', 'uUuuUu..MM.', 'uUuUUu.MMM.', '.uuuu.MMMM.', 'MMMMMMMMMM.'],
  bird: ['..OOO....', '.OOEOYY..', 'OOOOOYpp.', 'OOMMMO..p', 'OOMMMO...', '.OOOO....', '..Y.Y....'],
  glassCannon: ['......LLLL', '....LLLLWL', '..LLLLLLLL', 'LLLLLLLL..', 'LLLLLL....', '.ccccc....', 'cCCCCCc...', 'cC.C.Cc...', '.ccccc....'],
  horseshoe: ['AAA....AAA', '.AA....AA.', 'AAE....EAA', 'AAA....AAA', 'AAE....EAA', 'AAAA..AAAA', '.AAAAAAAA.', '..AAAAAA..'],
  gate: ['aaaaaaaaaaaaaaaaaaaaaaaa', 'a.a.a.a.a.a.a.a.a.a.a.a.', 'a.a.a.a.a.a.a.a.a.a.a.a.', 'a.a.a.a.a.a.a.a.a.a.a.a.', 'a.a.a.a.a.a.a.a.a.a.a.a.', 'a.a.a.a.a.a.a.a.a.a.a.a.'],
  podium: ['.......GGGGGG.......', '.......GGGGGG.......', 'ZZZZZZZGGGGGG.......', 'ZZZZZZZGGGGGGCCCCCCC', 'ZZZZZZZGGGGGGCCCCCCC', 'ZZZZZZZGGGGGGCCCCCCC'],
  coins: ['....GGGG....', '...DDDDDD...', '....GGGG.GGGG', '...DDDDDDDDDD', 'GGGG.GGGG.GGGG', 'DDDDDDDDDDDDDD', '.GGGG.GGGG.GGG', 'DDDDDDDDDDDDDD'],
  tophatTiny: ['.UUU.', '.UUU.', '.RRR.', 'UUUUU'],
  crownTiny: ['G.G.G', 'GGGGG', 'GRGNG'],
  pedestal: ['ZZZZZZZZZZZZ', '.AAAAAAAAAA.', '..AAAAAAAA..', '..AAAAAAAA..', '.ZZZZZZZZZZ.'],
  flame: ['....F.....', '...FF..F..', '..FFFFFF..', '.FFOOFFF..', 'FFOYYOFFF.', 'FOYYYYOFF.', '.FOOOOOF..'],
  ticket: ['YYYYYYYYYYYY', 'YDDYYYYYYDYY', '.YYYYYYYYDY.', '.YDDDYYYYDY.', 'YYYYYYYYYDYY', 'YYYYYYYYYYYY'],
  plane: ['......NN.....', '......NNN....', 'WW......NNN..', '.WWWWWWWWWWWW', 'WWWWWWWWWWWWW', 'WW......NNN..', '......NNN....'],
  banner: ['RRRRRRRRRR', 'RWWRRWWRRR', 'RRRRRRRRRR'],
  shield: ['NNNNNNNNNN', 'NNNNGGNNNN', 'NNNGGGGNNN', 'NGGGGGGGGN', 'NNNGGGGNNN', 'NNNGNNGNNN', '.NNNNNNNN.', '..NNNNNN..', '...NNNN...'],
  confetti: ['R....G....N.', '...U....Y...', '.Y...N.....R', '.....R..G...'],
  stairs: ['..........AAAA', '..........AAAA', '.......AAAAAAA', '.......AAAAAAA', '....AAAAAAAAAA', '....AAAAAAAAAA', '.AAAAAAAAAAAAA', '.AAAAAAAAAAAAA'],
  sling: ['C....C', 'C....C', '.CRRC.', '..CC..', '..CC..', '..CC..'],
  fence: ['WWWWWWWWWWWW', 'W..W..W..W.W', 'WWWWWWWWWWWW', 'W..W..W..W.W'],
  hole: ['.KKKKKKKKKK.', 'KKKKKKKKKKKK', '.KKKKKKKKKK.'],
  yoyo: ['..W..', '..W..', '..W..', '.RRR.', 'RRRRR', 'WWWWW', 'RRRRR', '.RRR.'],
  swan: ['...WW.....', '..WWWO....', '..WW......', '...WW.....', '...WW.....', '....WW..WW', '.WWWWWWWWW', 'WWWWWWWWWW', '.WWWWWWWW.'],
  note: ['.N', '.NN', '.N.', 'NN.'],
  hare: ['.WW.......', '..WW......', '..aWWaa...', '...aaaaEa.', '...aaaaaap', '.aaaaaaaa.', 'aaaaaaaaa.', '.aaa..aaa.', '.a.....a..'],
  zzz: ['WWW.....', '..W.....', '.W..WWW.', 'WWW...W.', '.....W..', '....WWW.'],
  sweat: ['L.', 'LL', '..', '.L', 'LL'],
  scale: ['.....GG.....', 'GGGGGGGGGGGG', 'G....GG....G', '.....GG.....', '.....GG.....', '...GGGGGG...'],
  pan: ['DDDDDD', '.DDDD.'],
  question: ['.AAAAAA.', 'AAAAAAAA', 'AA....AA', '......AA', '.....AAA', '....AAA.', '...AA...', '...AA...', '........', '...AA...', '...AA...'],
  chest: ['..CCCCCCCC..', '.CGGGGGGGGC.', '.GYGGYGGYGG.', 'CCCCCCCCCCCC', 'CcccccGGcccC', 'CccccDDccccC', 'CCCCCCCCCCCC', 'CcccccccccccC', 'CCCCCCCCCCCC'],
  sun: ['..OO..', '.OOOO.', 'OOOOOO', 'OOOOOO', '.OOOO.', '..OO..'],
  moon: ['.WW.', 'WW..', 'WW..', '.WW.'],
  rosetteBig: ['..WWWW..', '.WWWWWW.', 'WWWEEWWW', 'WWEEEWWW', 'WWWEEWWW', 'WWWEEWWW', '.WWEEWW.', '..WWWW..', '..W..W..', '.WW..WW.'],
  calendarBig: ['.E....E.', 'EEEEEEEE', 'EEEEEEEE', 'WWWWWWWW', 'WWWWWWWW', 'WEEWWEEW', 'WEEWWEEW', 'WWWWWWWW'],
  starBurst: ['W..W..W', '.W.W.W.', '..WWW..', 'WWWWWWW', '..WWW..', '.W.W.W.', 'W..W..W'],
  flameTrail: ['.......FFF..', '....FFFOOF..', '.FFFOOOYYOF.', 'FFOOOYYYYOFF', '.FFFOOOYYOF.', '....FFFOOF..', '.......FFF..'],
  chevrons: ['GG....GG....', '.GG....GG...', '..GG....GG..', '...GG....GG.', '..GG....GG..', '.GG....GG...', 'GG....GG....'],
  dust: ['..cc..', '.cccc.', 'cccccc', '.cccc.'],
  burst: ['...Y...', '.Y.Y.Y.', '..YYY..', 'YYYWYYY', '..YYY..', '.Y.Y.Y.', '...Y...'],
  medalS: ['R.N', '.R.', 'GGG', 'GDG', 'GGG'],
  mountain: ['...........G..........', '...........GR.........', '...........GRR........', '...........G...........', '..........WWW.........', '.........WWWWW........', '........AAWWWAA.......', '.......AAAAAAAAA......', '......AAAAAaAAAAA.....', '.....AAAAaaaAAAAAA....', '....AAAAaaaaaAAAAAA...', '...AAAAaaaaaaaAAAAAA..', '..AAAAaaaaaaaaaAAAAAA.', '.AAAAaaaaaaaaaaaAAAAAA', 'AAAAaaaaaaaaaaaaaAAAAA'],
  yoyoFront: ['......W.......', '......W.......', '......W.......', '......W.......', '....RRRRRR....', '..RRRRRRRRRR..', '.RRRrrrrrrRRR.', '.RRrRRRRRRrRR.', 'RRrRRRWWRRRrRR', 'RRrRRWAAWRRrRR', 'RRrRRWAAWRRrRR', 'RRrRRRWWRRRrRR', '.RRrRRRRRRrRR.', '.RRRrrrrrrRRR.', '..RRRRRRRRRR..', '....RRRRRR....'],
  arrowDown: ['..RR..', '..RR..', '..RR..', 'RRRRRR', '.RRRR.', '..RR..'],
  pebbles: ['A...A...A'],
  xEye: ['W.W', '.W.', 'W.W'],
  board: ['GGGGGGGGGGGGGGGGGGGGGG', 'GGGGGGGGGGGGGGGGGGGGGG', '......................', 'ZZZZZZZZZZZZZZZZZZZZZZ', 'ZZZZZZZZZZZZZZZZZZZZZZ', '......................', 'CCCCCCCCCCCCCCCCCCCCCC', 'CCCCCCCCCCCCCCCCCCCCCC', '......................', 'aaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaaaa'],
  boomerang: ['CCCC..........', 'cCCCCC........', '.ccCCCCC......', '..ccCCCCCC....', '...cccCCCC....', '....cccCCC....', '.....ccCCC....', '.....ccCCC....', '....ccCCCC....', '...ccCCCC.....', '..ccCCCC......', '.cCCCC........', 'CCCC..........'],
  gapArrow: ['Y..........................Y', 'Y.Y......................Y.Y', 'YYYYYYYYYYYYYYYYYYYYYYYYYYYY', 'Y.Y......................Y.Y', 'Y..........................Y'],
  tiers: ['..........GGGGGGGGGGGG..........', '..........GGGGGGGGGGGG..........', '..........DDDDDDDDDDDD..........', '.....ZZZZZZZZZZZZZZZZZZZZZZ.....', '.....ZZZZZZZZZZZZZZZZZZZZZZ.....', '.....aaaaaaaaaaaaaaaaaaaaaa.....', 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', 'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'],
  dizzy: ['..Y.....Y..', '.YYY...YYY.', '..Y.....Y..', '.....Y.....', '....YYY....', '.....Y.....'],
  cloud: ['....MMMM.....MMM....', '..MMMMMMMM.MMMMMMM..', '.MMMMMMMMMMMMMMMMMM.', 'MMMMMMMMMMMMMMMMMMMM', '.MMMMMMMMMMMMMMMMMM.'],
};

const ICON16: Record<string, readonly string[]> = {
  racer: ['............MM..', '...........MBBE.', '...........MBBBB', '..AA......MBB...', '....BBBBSSSBB...', 'AA.TBBBBSSSBB...', '..TTBBBBBBBBB...', '..T.BBBBBBBB....', '....BB....BB....', '...BB......BB...', '..HH........HH..'],
  overtake: ['..........GG....', '..........GGG...', '...GGGGGGGGGGG..', '...GGGGGGGGGGGG.', '...GGGGGGGGGGG..', '..........GGG...', '..........GG....', '................', '.AA.............', '.AAA............', 'AAAAAAAAA.......', 'AAAAAAAAAA......', 'AAAAAAAAA.......', '.AAA............', '.AA.............'],
  pacesetter: ['......RRRR......', '.......RR.......', '..A..WWWWWW..A..', '...WWWWWWWWWW...', '..WWWWWEWWWWWW..', '..WWWWWEWWWWWW..', '.WWWWWWEWWWWWWW.', '.WWWWWWEEEEWWWW.', '.WWWWWWWWWWWWWW.', '.WWWWWWWWWWWWWW.', '..WWWWWWWWWWWW..', '...WWWWWWWWWW...', '.....WWWWWW.....'],
  stampede: ['.........YY.....', '........YY......', '.......YYYYY....', '..........YY....', '.........YY.....', '...cc...Ycc.....', '..cccc.cccccc...', '.ccccccccccccc..', 'cccccccccccccccc', '.cccccccccccccc.', '..CC..CC..CC....', '..CC..CC..CC....'],
  tookLead: ['....NNNNNN......', '..NNNNNNNNNN....', '.NNNWWWWWWNNN...', '.NNWWWWEEWWWNN..', 'NNWWWWEEEWWWWNN.', 'NNWWWWWEEWWWWNN.', 'NNWWWWWEEWWWWNN.', 'NNWWWWWEEWWWWNN.', '.NNWWWEEEEWWNN..', '.NNNWWWWWWWNNN..', '..NNNNNNNNNNN...', '....NN...NN.....', '...NNN...NNN....', '...NN.....NN....'],
  comeback: ['...........VV...', '..........VVVV..', '.........VVVVVV.', '...........VV...', '...........VV...', 'VV.........VV...', 'VV.........VV...', '.VV.......VV....', '..VVV...VVV.....', '...VVVVVVV......', '.....VVV........'],
  pulledAway: ['.............RR.', '...........WWWR.', '..........WWWWW.', '.........WWNNWW.', '........WWWNNW..', '.......WWWWWW...', '..R...WWWWWW....', '..RR.WWWWWW.....', '...RRWWWWW......', '....RWWWW.......', '...OYOWW........', '..OYYO.R........', '.OYO...RR.......', 'OO......R.......'],
  marathon: ['..cccccccccccc..', '...WWWWWWWWWW...', '...WYYYYYYYYW...', '....WYYYYYYW....', '.....WYYYYW.....', '......WYYW......', '.......YY.......', '......WWYW......', '.....WWWYWW.....', '....WWWYYYWW....', '...WYYYYYYYYW...', '...WWWWWWWWWW...', '..cccccccccccc..'],
  charge: ['............GG..', '...........GGG..', 'GG........GGGG..', 'GGGGGGGGGGGGGG..', 'GG..G....GGGGG..', '....GGGGGGGGGG..', '...........GGG..', '............GG..', '....RRRRR.......', '....RRRRR.......', '....RR.RR.......'],
  photoFinish: ['....aaa.........', '..AAAAAAAAAAAA..', '.AAAAAAAAAAAAAA.', '.AAAAaaaaaAARRA.', '.AAAaaLLLaaAAAA.', '.AAAaLLWLLaAAAA.', '.AAAaLLLLLaAAAA.', '.AAAaaLLLaaAAAA.', '.AAAAaaaaaAAAAA.', '.AAAAAAAAAAAAAA.', '..AAAAAAAAAAAA..'],
  wireToWire: ['CC..........CC', 'CCWKWKWKWKWKCC', 'CCKWKWKWKWKWCC', 'CCWKWKWKWKWKCC', 'CC..........CC', 'CC..........CC', 'CC..........CC', 'CC..........CC', 'CC..........CC', 'cccc......cccc'],
  lastToFirst: ['...C......C.....', '...CGGGGGGC.....', '...C......C.....', '...CccccccC.....', '...C......C.....', '...CccccccC.....', '...C......C.....', '...CccccccC.....', '...C......C.....', '...CccccccC.....', '...C......C.....'],
  runaway: ['............WWW.', '..........WWWWW.', '.........WWWWWW.', '...WWW..WWWWWW..', '..WWWWWWWWWWWW..', '.WWWWWWWWWWWA...', '..AAWWWWWWWA....', '....AAWWWWA.....', '......AAAA......'],
  bridesmaid: ['....P..u..P.....', '...PPPuuuPPP....', '..PPuPPPuPPuP...', '...PPPYPPPuPP...', '....uPPPuPPP....', '.....VVVVVV.....', '......VVVV......', '......WWWW......', '......VVVV......', '.......VV.......', '.......VV.......'],
  woodenSpoon: ['.........cccc...', '........ccccCC..', '.......cccccCC..', '.......ccccCCC..', '........cCCCC...', '.......CC.......', '......CC........', '.....CC.........', '....CC..........', '...CC...........', '..CC............', '.CC.............'],
  snatchedIt: ['......aaaa......', '.......aa.......', '.......aa.......', '.......aa.......', '....AAAAAAAA....', '...AA......AA...', '..AA..GGGG..AA..', '..A..GGDDGG..A..', '..A..GGDDGG..A..', '..AA..GGGG..AA..', '...A........A...'],
  weekendWarrior: ['..K..K....K..K..', 'RRRRRRRRRRRRRRRR', 'RRRRRRRRRRRRRRRR', 'WWWWWWWWWWWWWWWW', 'WAAWAAWAAWGGWGGW', 'WAAWAAWAAWGGWGGW', 'WWWWWWWWWWWWWWWW', 'WAAWAAWAAWGGWGGW', 'WAAWAAWAAWGGWGGW', 'WWWWWWWWWWWWWWWW', 'WAAWAAWAAWGGWGGW', 'WAAWAAWAAWGGWGGW', 'WWWWWWWWWWWWWWWW'],
  fashionablyLate: ['...........aaa..', '...........aaa..', '..........aaaaa.', '...uuuu....MM...', '..uUUUuu...MM...', '.uUuuuUu...MM...', '.uUuUuUu..MMM...', '.uUuuUUu.MMMM...', '..uuuuu.MMMM....', 'MMMMMMMMMMMMM...'],
  earlyBird: ['.....OOOO.......', '....OOOOOO......', '....OOEOOOYY....', '...OOOOOOOYYPP..', '..OOOOOOOO...P..', '.OOOOMMMOO...PP.', 'OOOOMMMMMO....P.', 'OOOOMMMMMO......', '.OOOOMMMO.......', '...OOOOO........', '....Y..Y........', '...YY.YY........'],
  glassCannon: ['........LLLL....', '......LLLLWLL...', '....LLLLLLLLLL..', '..LLLLLLLLLLLL..', 'LLLLLLLLLLLL....', 'LLLLLLLLLL......', '.LLccccc........', '..cCCCCCc.......', '..cC.C.Cc.......', '..cCCCCCc.......', '...ccccc........'],
  firstSteps: ['.........MMMM...', '........MMMMMM..', '........MM..MM..', '........M....M..', '................', '................', '..MMMM..........', '.MMMMMM.........', '.MM..MM.........', '.M....M.........'],
  regular: ['.AAAA......AAAA.', '..AA........AA..', '.AAE........EAA.', '.AAA........AAA.', '.AAE........EAA.', '.AAA........AAA.', '.AAAA......AAAA.', '..AAAA....AAAA..', '..AAAAAAAAAAAA..', '...AAAAAAAAAA...', '.....AAAAAA.....'],
  veteran: ['..C..........C..', '..CC........CC..', '..CCC......CCC..', '...CCCCCCCCCC...', '...CSSSSSSSSC...', '...CSSSSSSSSC...', '....CCCCCCCC....', '.......AA.......', '......A..A......', '......AAAA......'],
  centurion: ['...RRRRRRRR.....', '..RRRRRRRRRR....', '......GG........', '....GGGGGGGG....', '...GGGGGGGGGG...', '..GGGGGGGGGGGG..', '..GG........GG..', '..GG..GGGG..GG..', '..GG...GG...GG..', '..GG...GG...GG..', '...G...GG...G...'],
  ironHorse: ['WW..............', '.WWW............', '..aa......aaaaa.', '..aa......aLLLa.', '.aaaa.....aLLLa.', 'aaaaaaaaaaaaaaa.', 'aaaRRaaaaaaaaaa.', 'aaaaaaaaaaaaaaaa', '.ZZ...ZZZ..ZZZ..', 'ZZZZ.ZZZZZZZZZZ.', '.ZZ...ZZZ..ZZZ..'],
  firstWin: ['.......GG.......', '.......GG.......', '......GGGG......', 'GGGGGGGGGGGGGGGG', '.GGGGGGGGGGGGGG.', '...GGGGGGGGGG...', '....GGGGGGGG....', '...GGGGGGGGGG...', '...GGGG..GGGG...', '..GGG......GGG..', '.GG..........GG.'],
  contender: ['....RRRRRRR.....', '...RRRRRRRRR....', '..RRRRRRRRRRR...', '..RRRRRRRRRRRR..', '.RRRRRRRRRRRRR..', '.RRRWRRRRRRRRR..', '..RRRRRRRRRRR...', '....RRRRRRRR....', '....WWWWWWWW....', '....WWWWWWWW....', '....RRRRRRRR....'],
  serialWinner: ['..GGGGGGGGGGGG..', 'GGGGGGGGGGGGGGGG', 'G.GGGGGGGGGGGG.G', 'G.GGGGGGGGGGGG.G', '.GGGGGGGGGGGGGG.', '...GGGGGGGGGG...', '.....GGGGGG.....', '.......GG.......', '.......GG.......', '.....GGGGGG.....', '....CCCCCCCC....', '....CCCCCCCC....'],
  legend: ['....V......V....', '...VV......VV...', '..VV........VV..', '.VVv........vVV.', '.VV..........VV.', 'VVv..........vVV', '.VV..........VV.', '.vVV........VVv.', '..VVV......VVV..', '...VVVV..VVVV...', '.......GG.......', '......G..G......'],
  onTheBox: ['......YY........', '.....YYYY.......', '......YY........', '.....ZZZZZ......', '.....ZZZZZ......', 'AAAAAZZZZZ......', 'AAAAAZZZZZCCCCC.', 'AAAAAZZZZZCCCCC.', 'AAAAAZZZZZCCCCC.', 'AAAAAZZZZZCCCCC.'],
  podiumRegular: ['.W.W....W..W....', '..WWWW...WWWW...', '..WYYW...WYYW...', '..WYYW...WYYW...', '..WYYW...WYYW...', '...WW.....WW....', '...WW.....WW....', '...WW.....WW....', '..WWWW...WWWW...'],
  podiumFixture: ['..RRR....NNN....', '...RRR..NNN.....', '....RRRNNN......', '.....RRNN.......', '......GG........', '....GGGGGG......', '...GGGDDGGG.....', '...GGDDDDGG.....', '...GGGDDGGG.....', '....GGGGGG......'],
  podiumLegend: ['..........Y.Y...', '...........Y....', '..........W.W...', '.........VV.....', '........VVV.....', '.......VVV......', '......GVV.......', '.....VVVVV......', '....VVVVVV......', '...VVWWWVV......', '..VVVWWWV.......', '..VVVVVV........', '...VVVV.........'],
  tenMillion: ['....GGGGGG....', '...GGGGGGGG...', '..GGDDDDDDGG..', '..GGGGDDGGGG..', '..GGGGDDGGGG..', '..GGGGDDGGGG..', '..GGGGDDGGGG..', '...GGGGGGGG...', '....GGGGGG....'],
  hundredMillion: ['..GGGGGG........', '.DDDDDDDD.......', '..GGGGGG........', '.DDDDDDDD.GGGGGG', '..GGGGGG.DDDDDDD', '.DDDDDDDD.GGGGGG', '..GGGGGG.DDDDDDD', '.DDDDDDDD.GGGGGG', '..GGGGGG.DDDDDDD'],
  halfBillion: ['......CC........', '.....CCCC.......', '......cc........', '.....cccc.......', '...cccccccc.....', '..cccccGcccc....', '.ccccGGGGGccc...', '.cccccGcccccc...', '.ccccGGGGGccc...', '.cccccccGcccc...', '.ccccGGGGGccc...', '..cccccGccccc...', '...ccccccccc....'],
  billionaire: ['....GGGGGGG.....', '....GDDDDDG.....', '....GGGGGGG.....', 'GGGGGGG.GGGGGGG.', 'GDDDDDG.GDDDDDG.', 'GGGGGGG.GGGGGGG.'],
  tokenTycoon: ['...QQQQQQQQ.....', '..QWQQQQQQQQ....', '.QWQQQQQQQQQQ...', 'LLLLLLLLLLLLLL..', '.QQQQQQQQQQQQ...', '..QQQQQQQQQQ....', '...QQQQQQQQ.....', '....QQQQQQ......', '.....QQQQ.......', '......QQ........'],
  firstHat: ['....CCCCCC......', '...CCCCCCCC.....', '..CCCCCCCCCC....', '..CCCCCCCCCCCC..', '..cccccccccccccc'],
  hatHoarder2: ['...UUUUUUUU.....', '...UUUUUUUU.....', '...UUUUUUUU.....', '...UUUUUUUU.....', '...RRRRRRRR.....', '...UUUUUUUU.....', 'UUUUUUUUUUUUUU..'],
  hatHoarder3: ['......VVV.......', '.....VVVVV......', '....VVVVVVV.....', '....NNNNNNN.....', '...NNNNNNNNN....', '..NNNNNNNNNNN...', '....RRRRRRR.....', '...RRRRRRRRR....', '..RRRRRRRRRRR...', '.RRRRRRRRRRRRR..'],
  hatHoarder4: ['.......GG.......', '..RR...CC...NN..', '.RRRR..CC..NNNN.', 'RRRRRRCCCCNNNNNN', '.......CC.......', '...VV..CC..PP...', '..VVVV.CC.PPPP..', '.VVVVVVCCPPPPPP.', '.......CC.......', '.......CC.......', '.....CCCCCC.....'],
  rareFind: ['..N..........N..', '..NN........NN..', '..NNNN....NNNN..', '...NNNNNNNNNN...', '...NNNNGGNNNN...', '....NNNNNNNN....'],
  epicFind: ['.M............M.', '.MM..........MM.', '..MM..UUUU..MM..', '...MMUUUUUUMM...', '....UUUUUUUU....', '...UUUUUUUUUU...', '...UUGGGGGGUU...', '...GGGGGGGGGG...'],
  legendaryFind: ['...CCCCCCCCCC...', '..CCCCCCCCCCCC..', '..CGGGGGGGGGGC..', '.GYGGYGGGYGGGG..', 'CCCCCCCCCCCCCCCC', 'CcccccccGGcccccC', 'CcccccccDDcccccC', 'CCCCCCCCCCCCCCCC', 'CccccccccccccccC', 'CCCCCCCCCCCCCCCC'],
  hatTrick: ['....WW..WW......', '....WW..WW......', '....WP..WP......', '....WW..WW......', '....WWWWWW......', '...WWEWWEWW.....', '...WWWWPWWW.....', '.aaaaaaaaaaaa...', '..aaaaaaaaaa....', '..aaaaaaaaaa....', '..aRRRRRRRRa....', '..aaaaaaaaaa....', '...aaaaaaaa.....'],
  podiumRun: ['......F.........', '.....FF....F....', '.....FFF..FF....', '....FFFF.FFF....', '...FFFOFFFFF....', '...FFOOOFFFF....', '..FFOOYOOFFFF...', '..FOOYYYOOFFF...', '..FOYYYYYOOFF...', '..FOOYYYYOOF....', '...FOOOOOOF.....', '....FFFFFF......'],
  leagueDebut: ['YYYYYYYYYYYYYYYY', 'YYDDDDYYYYYDYYYY', '.YYYYYYYYYYDYYY.', '.YDDDYYYYYYDYYY.', 'YYYYYYYYYYYDYYYY', 'YYYYYYYYYYYYYYYY'],
  topFlight: ['........NN......', '........NNN.....', 'WWWW.....NNN....', '.WWWWWWWWWWWWWW.', 'WWWWWWWWWWWWWWWW', '.WWWWWWWWWWWWW..', 'WWWW.....NNN....', '........NNN.....', '........NN......'],
  divisionChampion: ['.NNNNNNNNNNNNNN.', '.NNNNNNGGNNNNNN.', '.NNNNNGGGGNNNNN.', '.NNNGGGGGGGGNNN.', '.NNNNGGGGGGNNNN.', '.NNNNGGNNGGNNNN.', '..NNNNNNNNNNNN..', '...NNNNNNNNNN...', '....NNNNNNNN....', '......NNNN......'],
  ultimateChampion: ['..G....G....G...', '..GG..GGG..GG...', '..GGGGGGGGGGG...', '..GGRGGGNGGRG...', '..GGGGGGGGGGG...', '..DDDDDDDDDDD...'],
  promoted: ['............VV..', '...........VVVV.', '..........VVVVVV', '............VV..', '.........AA.VV..', '.........AA.VV..', '......AAAAA.....', '......AAAAA.....', '...AAAAAAAA.....', '...AAAAAAAA.....', 'AAAAAAAAAAA.....'],
  giantKiller: ['..CC......CC....', '..CC......CC....', '...CC....CC.....', '...CRRRRRRC.....', '....CCRACCC.....', '.....CCCC.......', '......CC........', '......CC........', '......CC........', '......CC........'],
  greatEscape: ['.GGGG...........', 'GG..GG..........', 'GG..GGGGGGGGGGGG', 'GG..GG.....GG.GG', '.GGGG......GG...'],
  yoyo: ['......W.........', '......W.........', '......W.........', '......W.........', '....RRRRR.......', '...RRRRRRR......', '...WWWWWWW......', '...RRRRRRR......', '....RRRRR.......'],
  swanSong: ['.....WW.....N...', '....WWWO....NN..', '....WW......N...', '.....WW....NN...', '.....WW.........', '......WW........', '......WW...WW...', '...WWWWWWWWWWW..', '..WWWWWWWWWWWW..', '...WWWWWWWWWW...', 'LLLLLLLLLLLLLLLL'],
  ghostHorse: ['..X.......X.....', '..XX.....XX.....', '..XXXXXXXXX.....', '.XXXXXXXXXXX....', '.XXEEXXXEEXX....', '.XXEEXXXEEXX....', '.XXXXXXXXXXX....', '.XXXXEEEXXXX....', '.XXXXXXXXXXX....', '.XXXXXXXXXXX....', '.X.XX.XX.XX.X...'],
  hare: ['..WW............', '...WW...........', '...AWWAA........', '....AAAAEA......', '....AAAAAAP.....', '..AAAAAAAA......', '.AAAAAAAAA......', 'WAAAAAAAAA......', '.AAAA..AAA......', '..AA.....AA.....'],
  asleep: ['..........WWW...', '...........W....', '..MMM.....WWW...', '..MMM.......WW..', '.MBBBBB......W..', '.MBBEEB.....WW..', 'MBBBBBBB........', 'MBBBBBBB........', 'MBBB............', 'MBBB............', 'BB..............', 'BB..............'],
  lastGasp: ['...........L....', '..........L.L...', '...........L....', '..OOOOOO........', '.OOOOOOOO....OO.', 'OOEOOOOOOO..OOO.', 'OOOOOOOOOOOOOOO.', '.OOOOOOOO....OO.', '..OOOOOO........'],
  nemesis: ['..RR........RR..', '...RR......RR...', '....RRR..RRR....', '................', '..WWWW....WWWW..', '.WWWEEW..WEEWWW.', '.WWWEEW..WEEWWW.', '..WWWW....WWWW..'],
  exactlyAverage: ['.......GG.......', '..GGGGGGGGGGGG..', '..G....GG....G..', '.DDD...GG...DDD.', 'DDDDD..GG..DDDDD', '.......GG.......', '.......GG.......', '.....GGGGGG.....'],
  question: ['....AAAAAA......', '...AAAAAAAA.....', '...AA....AA.....', '.........AA.....', '........AAA.....', '.......AAA......', '......AA........', '......AA........', '................', '......AA........', '......AA........'],
};

const MEDAL: readonly string[] = ['RR....NN', '.RR..NN.', '..RRNN..', '...GG...', '.GGGGGG.', 'GGYGGGGD', 'GYGGGGGD', 'GGGGGGGD', 'GGGGGGGD', '.GGGGGD.', '..DDDD..'];

const METAL: Record<'gold' | 'silver' | 'bronze', Palette> = {
  gold: { G: '#FFD700', Y: '#fff6b0', D: '#b8860b' },
  silver: { G: '#cfd8dc', Y: '#ffffff', D: '#78909c' },
  bronze: { G: '#cd7f32', Y: '#f6c08a', D: '#8a4b14' },
};

const RAIN = ['#FF0000', '#FF7F00', '#FFFF00', '#00FF00', '#0000FF', '#8B00FF'];

// The race sprite as letter rows, with the eye (which GRID folds into the body) laid back in from the face.
const SLOT_CHAR = { B: 'B', M: 'M', T: 'T', S: 'S', H: 'H' } as const;
const HR: readonly string[] = GRID.map((row, y) => row.map((tag, x) => {
  const face = FACE_ROWS[y - 2]?.[x - (SPRITE_WIDTH - 8)];
  return face === 'E' ? 'E' : tag ? SLOT_CHAR[tag] : '.';
}).join(''));
// Half-size sprite for horses in the distance: every other row and column.
const MINI = HR.filter((_, y) => y % 2 === 1).map((r) => [...r].filter((_, x) => x % 2 === 1).join('')).slice(1);

const hatColours = (h: Hat): Palette => ('colors' in h ? h.colors : h.variants[0]!) as Palette;

export type SceneApi = {
  t(): number;
  dot(x: number, y: number, col: string): void;
  rect(x: number, y: number, w: number, h: number, col: string): void;
  plain(col: string): void;
  put(rows: readonly string[], x: number, y: number, pal?: Palette | PaletteFn, opts?: PutOptions): void;
  prop(name: string, x: number, y: number, opts?: PutOptions): void;
  horse(x: number, y: number, colour?: string, opts?: PutOptions): void;
  big(x: number, y: number, colour?: string, opts?: PutOptions): void;
  pony(x: number, y: number, colour?: string, opts?: PutOptions): void;
  face(x: number, y: number, colour?: string, opts?: PutOptions): void;
  hat(h: Hat, x: number, y: number, colOf?: PaletteFn): void;
  bigHat(h: Hat, x: number, y: number, colOf?: PaletteFn): void;
};

export type Scene = (s: SceneApi) => void;

/** Runs a scene at frame `t` and returns its 76x76 pixels, row-major; undefined where nothing was drawn. */
export function drawScene(fn: Scene, t: number): (string | undefined)[] {
  const SZ = SCENE_SIZE;
  const px: (string | undefined)[] = new Array(SZ * SZ);
  const api: SceneApi = {
    t: () => t,
    dot: (x, y, col) => { if (x >= 0 && y >= 0 && x < SZ && y < SZ) px[(y | 0) * SZ + (x | 0)] = col; },
    rect: (x, y, w, h, col) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) api.dot(x + i, y + j, col); },
    plain: (col) => api.rect(0, 0, SZ, SZ, col),
    put: (rows, x, y, pal = P, { flip = false, scale = 2 } = {}) => rows.forEach((r, j) => [...r].forEach((ch, i) => {
      if (ch === '.') return;
      const col = typeof pal === 'function' ? pal(ch) : pal[ch];
      if (!col) return;
      const xi = flip ? r.length - 1 - i : i;
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) api.dot(x + xi * scale + sx, y + j * scale + sy, col);
    })),
    prop: (name, x, y, opts) => api.put(PR[name]!, x, y, P, opts),
    horse: (x, y, colour = 'brown', opts = {}) => api.put(HR, x, y, HORSES[colour], { scale: 1, ...opts }),
    big: (x, y, colour = 'brown', opts = {}) => api.put(HR, x, y, HORSES[colour], { scale: 2, ...opts }),
    pony: (x, y, colour = 'grey', opts = {}) => api.put(MINI, x, y, HORSES[colour], { scale: 1, ...opts }),
    face: (x, y, colour = 'brown', opts = {}) => api.put(FACE_ROWS, x, y, HORSES[colour], { scale: 2, ...opts }),
    // Hats sit on the sprite as in the race: rows above the 4th overhang upwards, columns from 23.
    hat: (h, x, y, colOf) => {
      const ext = Math.max(0, h.rows.length - 4), c = hatColours(h);
      h.rows.forEach((r, i) => [...r].forEach((ch, j) => { if (ch !== '.') api.dot(x + 23 + j, y + i - ext, (colOf ? colOf(ch) : c[ch])!); }));
    },
    bigHat: (h, x, y, colOf) => {
      const ext = Math.max(0, h.rows.length - 4), c = hatColours(h);
      h.rows.forEach((r, i) => [...r].forEach((ch, j) => { if (ch !== '.') api.rect(x + (23 + j) * 2, y + (i - ext) * 2, 2, 2, (colOf ? colOf(ch) : c[ch])!); }));
    },
  };
  fn(api);
  return px;
}

// A detailed 16x16 object on its own at scale k, centred in the scene.
function solo(s: SceneApi, name: string, k = 4, dy = 0): void {
  const rows = ICON16[name]!;
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== '.') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }));
  const w = (x1 - x0 + 1) * k, h = (y1 - y0 + 1) * k;
  s.put(rows, Math.round(38 - w / 2) - x0 * k, Math.round(38 - h / 2) - y0 * k + dy, C16, { scale: k });
}

const SKY = '#5b8fd0', NIGHT = '#1b2244', DUSK = '#b0566e', MEADOW = '#5f9e5a', ROYAL = '#5a3d8a', SLATE = '#56607a', SAND = '#d9b77a', TEAL = '#2f7f7a', BRICK = '#9c3d32', NAVY = '#1c2b52';
const XS = ['W.W', '.W.', 'W.W'];
const LAST_TO_FIRST_ARROW = ['....VV....', '...VVVV...', '..VVVVVV..', '.VVVVVVVV.', 'VVVVVVVVVV', '...VVVV...', '...VVVV...', '...VVVV...', '...VVVV...', '...VVVV...', '...VVVV...', '...VVVV...'];
const CROWN = ['A...A...A', 'A..AAA..A', 'AA.AAA.AA', 'AAAAAAAAA', 'AQAARAANA', 'AAAAAAAAA'];
const CROWN_GEMS: Palette = { Q: '#e53935', R: '#1e88e5', N: '#43a047' };
const H2 = (s: SceneApi, x = 6, y = 32, c = 'brown', o?: PutOptions) => s.big(x, y, c, o);

/** Every badge scene, keyed by the registry's `scene`; `question` is the locked-secret face. */
export const SCENES: Record<string, Scene> = {
  'racer': (s) => { s.plain(SKY); H2(s, 6, 20); s.prop('dust', 14, 62, { scale: 2 }); s.prop('dust', 24, 66, { scale: 1 }); },
  'overtake': (s) => { s.plain(SKY); s.prop('chevrons', 18, 10, { scale: 3 }); s.horse(6, 38, 'grey'); s.horse(30, 42); },
  'pacesetter': (s) => { s.plain(SKY); solo(s, 'pacesetter'); },
  // A herd at full gallop under a dust cloud.
  'stampede': (s) => { s.plain(SAND); s.horse(2, 22, 'black'); s.horse(24, 28, 'grey'); s.horse(40, 36); s.prop('cloud', 0, 62, { scale: 2 }); s.prop('cloud', 30, 60, { scale: 2 }); },
  'took-the-lead': (s) => { s.plain(SKY); solo(s, 'tookLead'); },
  // A boomerang on its way back.
  'comeback': (s) => { s.plain(SKY); s.prop('boomerang', 14, 10, { scale: 4 }); for (const [x, y] of [[62, 10], [66, 20], [68, 32], [66, 44], [62, 54]] as const) s.rect(x, y, 4, 2, '#ffffff'); },
  // The gap, measured.
  'pulled-away': (s) => { s.plain(SKY); s.rect(0, 62, 76, 14, '#8a6234'); s.horse(40, 40); s.pony(4, 52, 'grey'); s.prop('gapArrow', 6, 28, { scale: 2 }); },
  'marathon': (s) => { s.plain(SKY); s.rect(0, 0, 38, 76, NIGHT); s.prop('moon', 10, 10, { scale: 3 }); s.prop('sun', 52, 10, { scale: 2 }); s.rect(0, 62, 76, 14, '#8a6234'); s.horse(22, 40); },
  'charge': (s) => { s.plain(BRICK); solo(s, 'charge'); },
  'photo-finish': (s) => { s.plain(SKY); solo(s, 'photoFinish'); },
  'wire-to-wire': (s) => { s.plain(MEADOW); solo(s, 'wireToWire'); },
  // The horse's old spot at the bottom, the horse now at the top, an arrow between.
  'last-to-first': (s) => { s.plain(SKY); s.horse(34, 46, 'shadow'); s.horse(34, 12); s.prop('star', 30, 4, { scale: 2 }); s.put(LAST_TO_FIRST_ARROW, 6, 18, P, { scale: 3 }); },
  'runaway': (s) => { s.plain(SKY); H2(s, 6, 26); s.prop('wing', 18, 14, { scale: 3 }); },
  'bridesmaid': (s) => { s.plain(SKY); solo(s, 'bridesmaid'); },
  'wooden-spoon': (s) => { s.plain(SLATE); solo(s, 'woodenSpoon'); },
  'snatched-it': (s) => { s.plain(SKY); for (let y = 0; y < 76; y += 4) s.rect(58, y, 4, 2, (y / 4) % 2 ? '#ffffff' : '#2b2b2b'); H2(s, 2, 22); s.prop('burst', 56, 12, { scale: 2 }); },
  'weekend-warrior': (s) => { s.plain(SKY); solo(s, 'weekendWarrior', 3); },
  'fashionably-late': (s) => { s.plain(MEADOW); solo(s, 'fashionablyLate'); },
  'early-bird': (s) => { s.plain(SAND); solo(s, 'earlyBird'); },
  'glass-cannon': (s) => { s.plain(NAVY); H2(s, 6, 22, 'glass'); s.put(['W.......W', '.W.....W.', 'W.......W'], 22, 8, P, { scale: 2 }); s.rect(30, 38, 1, 8, '#ffffff'); s.rect(31, 45, 3, 1, '#ffffff'); },
  'family-races': (s) => { s.plain(SKY); solo(s, 'regular'); },
  'family-wins': (s) => { s.plain(NAVY); solo(s, 'serialWinner'); },
  'family-podiums': (s) => { s.plain(ROYAL); solo(s, 'onTheBox'); },
  'family-tokens': (s) => { s.plain(TEAL); solo(s, 'hundredMillion'); },
  'family-hats': (s) => { s.plain(SKY); solo(s, 'hatHoarder2'); },
  'rare-find': (s) => { s.plain(NAVY); solo(s, 'rareFind', 4); },
  'epic-find': (s) => { s.plain(ROYAL); solo(s, 'epicFind', 4); },
  // The crown's gold cycles through the rainbow, one colour per frame.
  'legendary-find': (s) => {
    s.plain(NAVY);
    const t = s.t();
    s.put(CROWN, 16, 14, (ch) => (ch === 'A' ? RAIN[t % 6] : CROWN_GEMS[ch]), { scale: 5 });
    s.prop('pedestal', 14, 50, { scale: 4 }); s.put(XS, 6, 12, P, { scale: 2 }); s.put(XS, 62, 20, P, { scale: 2 });
  },
  'hat-trick': (s) => { s.plain(NAVY); H2(s); s.prop('star', 12, 14, { scale: 2 }); s.prop('star', 30, 8, { scale: 2 }); s.prop('star', 48, 14, { scale: 2 }); },
  // A garland of five medals: a podium in each of five races running.
  'podium-run': (s) => {
    s.plain(NAVY);
    for (let x = 2; x < 74; x++) s.rect(x, 22 + Math.round(8 * Math.sin((Math.PI * (x - 2)) / 72)), 1, 1, '#f5e9d3');
    (['bronze', 'silver', 'gold', 'silver', 'gold'] as const).forEach((m, i) => {
      const x = 6 + i * 13, y = 24 + Math.round(8 * Math.sin((Math.PI * (x + 6 - 2)) / 72));
      s.put(MEDAL, x, y, { ...P, ...METAL[m] }, { scale: 2 });
    });
  },
  'league-debut': (s) => { s.plain(ROYAL); solo(s, 'leagueDebut'); },
  // The league's tiers, the horse on the top one.
  'top-flight': (s) => { s.plain(SKY); s.prop('tiers', 6, 46, { scale: 2 }); s.horse(22, 22); },
  'division-champion': (s) => { s.plain(ROYAL); solo(s, 'divisionChampion'); },
  'ultimate-champion': (s) => { s.plain(ROYAL); solo(s, 'ultimateChampion'); },
  'promoted': (s) => { s.plain(SKY); s.prop('stairs', 6, 52, { scale: 3 }); H2(s, 12, 10); },
  // David and Goliath: the giant facing left, seeing stars; the small horse facing it.
  'giant-killer': (s) => { s.plain(SKY); s.rect(0, 66, 76, 10, '#3f7f3f'); H2(s, 22, 20, 'black', { flip: true }); s.rect(26, 28, 6, 6, '#3b3b3b'); s.prop('xEye', 27, 29, { scale: 2 }); s.horse(2, 44); },
  'great-escape': (s) => { s.plain(MEADOW); solo(s, 'greatEscape'); },
  'yo-yo': (s) => { s.plain(SKY); s.prop('yoyoFront', 17, 6, { scale: 3 }); s.prop('arrowUp', 6, 34, { scale: 2 }); s.prop('arrowDown', 58, 34, { scale: 2 }); },
  'swan-song': (s) => { s.plain(DUSK); solo(s, 'swanSong'); },
  'ghost-horse': (s) => { s.plain(NIGHT); H2(s, 6, 24, 'ghost'); s.prop('moon', 20, 10, { scale: 2 }); },
  'the-hare': (s) => { s.plain(MEADOW); H2(s, -22, 32); s.prop('hare', 38, 30, { scale: 3 }); },
  'asleep-at-the-gate': (s) => { s.plain(NIGHT); solo(s, 'asleep'); },
  'last-gasp': (s) => { s.plain(SKY); solo(s, 'lastGasp'); },
  'nemesis': (s) => { s.plain(BRICK); solo(s, 'nemesis'); },
  'exactly-average': (s) => { s.plain(NAVY); solo(s, 'exactlyAverage'); },
  'question': (s) => { s.plain('#33334a'); solo(s, 'question'); },
};

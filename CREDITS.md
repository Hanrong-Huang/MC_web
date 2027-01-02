# Credits

Everything not listed here (textures, mobs, creature voices, sound effects,
synth instruments) is generated procedurally in code. The music itself is written for
this game (`src/engine/audio/pieces.ts`, `src/rifts/audio/`).

## Libraries

| Library | License | Use |
|---|---|---|
| [three.js](https://threejs.org/) | MIT | WebGL rendering |

## Fonts (`public/fonts/`)

`cn10.woff2` and `small12.woff2` are the Chinese pixel letters. They hold only the characters the game uses, cut from
open fonts under the SIL Open Font License 1.1, which allows use in a game that is sold. The licence ships next to
them as `public/fonts/OFL.txt`.

| Font | Use |
|---|---|
| Ark Pixel Font, by TakWolf | most characters, 10 and 12 pixels high |
| Fusion Pixel Font, by TakWolf | characters Ark Pixel does not have yet |
| BoutiqueBitmap9x9 | a few gaps |
| Cubic 11 | a few gaps |

## Pixel effects (`public/fx/`)

Blasts, hits, sparkles, splashes and lightning are frames painted by
`scripts/bake-effects.mjs` with [pixelfx](https://github.com/patch-gg/pixelfx) (commit 5294518),
MIT License, Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez. Its simulation code and many of its
effects adapt Hugo Duprez's [pixel art VFX for Sprite Fusion](https://www.spritefusion.com/pixel-art-vfx) (MIT).
Its font is not used.

| Here | From |
|---|---|
| `plasma` `slam` `hit` `crit` `block` `claw` `poof` `splash` `burst` `zap` `frost` `dark` | pixelfx effects, some with other colours and cut shorter |
| `blast` | made for this game after pixelfx's small explosion |
| `gather` `strike` `love` `shock` `dust` `sweep` `runes` `rising` `twinkle` `crackle` `flame` `column` | made for this game with pixelfx's drawing tools |

The licence, which also ships next to the files as `public/fx/LICENSE.txt`:

```
MIT License

Copyright (c) 2026 Patch
Copyright (c) 2026 Hugo Duprez

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Audio samples (`public/audio/`, about 7 MB)

`scripts/fetch-samples.sh` fetches the originals, `scripts/bake-audio.py` paints
what is not a single recording, and `scripts/encode-samples.mjs` trims, tunes,
level-matches, fades and re-encodes everything as MP3. The game loads a folder
only when a piece of music or a place asks for it.

| Folder | Source | Author | License |
|---|---|---|---|
| `piano/` | [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) (velocity layer 6, via [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano)) | Alexander Holm | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `harp/` `cello/` `celli/` `strings/` `basses/` `spic/` `trem/` `flute/` `oboe/` `clarinet/` `horn/` `brass/` (tenor trombone), and in `drums/` the timpani and big mallet drum, in `metal/` the gong | [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE) | Versilian Studios / Sam Gossner | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bell/` (hand chimes) `celesta/` (glockenspiel) `glass/` (bowed vibraphone) `kalimba/` `ocarina/` `zither/` (dan tranh) `chimes/` (tubular bells) `clock/` (woodblock and anvil), and in `drums/` the bass and frame drums, in `metal/` the cymbal | [VCSL, Versilian Community Sample Library](https://github.com/sgossner/VCSL) | Versilian Studios / Sam Gossner and contributors | CC0 1.0 |
| `dongxiao/` (xiao, the end-blown bamboo flute) `qudi/` (bamboo side flute) | [pattingthestar instruments](https://github.com/NeoSoundFonts/pattingthestar-instruments) | pattingthestar; prepared by Yingchun Soul | CC0 1.0 |
| `erhu/` | [Aliexpress erhu](https://github.com/sfzinstruments/aliexpress-erhu) | sfzinstruments and its contributors | CC0 1.0 |
| `zheng/` (guzheng) | [XSXB-Band-Samples](https://github.com/sparklecatta-lang/XSXB-Band-Samples), cut from [a recording on Freesound](https://freesound.org/people/Pufermufin/sounds/396868/) | Pufermufin; cut by sparklecatta-lang | CC0 1.0 |
| `gongs/` (clapper drum, two gongs and cymbals of the Beijing opera) | [Beijing Opera Percussion Instrument Dataset](https://doi.org/10.5281/zenodo.1285212) | Mi Tian, Ajay Srinivasamurthy, Mark Sandler and Xavier Serra; played by Ying Wan | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `dragon/` (the ink dragon's entrance) | made for this game. Suona melody: Haro (唢呐旋律：Haro). Played on the xiao, erhu, guzheng and gongs listed here; the suona is synthesized | Haro; the players and makers above | as the recordings above (CC0 1.0; the gongs CC BY 4.0) |
| `lone/` `bows/` `pluck/` (one cello: bowed, short bows, plucked), and in `city/` the hand on its body | [Karoryfer x bigcat cello](https://github.com/sfzinstruments/karoryfer-bigcat.cello) | Karoryfer Samples and bigcat Instruments; played by Kamila Borowiak | CC0 1.0 |
| `wine/` (rubbed wine glasses) `organ/` (pipe organ), and in `city/` the brake drum and the wind chimes | [VCSL, Versilian Community Sample Library](https://github.com/sgossner/VCSL) | Versilian Studios / Sam Gossner and contributors | CC0 1.0 |
| `pad/` | made for this game by stretching VSCO 2 CE strings | | CC0 1.0 (source) |
| `choir/` | made for this game, all synthesis | | |
| `amb/` rain, roof, surf, waves, fire | the field recordings below, from the ESC-10 part of [ESC-50](https://github.com/karolpiczak/ESC-50) | collected by Karol J. Piczak | ESC-10: CC BY 3.0; each clip: CC0 1.0 |
| `amb/` wind, canopy, stream, cave, deep, embers | made for this game, all synthesis | | |

The piano samples are changed from the original (trimmed to 4–9 s, faded,
downmixed, 32 kHz MP3), and so are the field recordings (cut, mixed, looped,
filtered); the CC BY 3.0 attributions above cover that use.

The gongs are changed from the original too (single strokes chosen, trimmed,
faded, brought to one level, MP3); the CC BY 4.0 attribution covers that use.

Field recordings, all [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
on freesound.org according to the ESC-50 licence file:

| ESC-10 clip | Original | By | Used for |
|---|---|---|---|
| 3-157149 | raininwoods | klangfabrik | rain |
| 5-198321 | rain | schafferdavid | rain |
| 5-181766 | rain | laura222 | rain |
| 2-117625 | Tent - int - rain on canvas | soundmary | rain on a roof |
| 2-72970 | RAIN indoors | bsyapril88 | rain on a roof |
| 4-182613 (A, B) | CFX-20130331-UK-DorsetSeaBeach02 | Carlvus | surf, waves |
| 5-208810 (A, B) | sea waves atmo | monotraum | surf, waves |
| 2-125966 | Waves in sea | Ryding | surf, waves |
| 2-133863 | EXT RED SEA | vhlam | surf, waves |
| 4-204618 | 8am | jareilly | surf, waves |
| 4-182368 | Fire Crackling 02 | kingsrow | fire |
| 3-158476 | fire burning | SoundCollectah | fire |
| 3-145774 | crackling_fire_021012 | sagetyrtle | fire |

Other colours heard in the music (felt piano, pizzicato, xiao, dizi, fiddle and
so on) are not separate recordings: they are played from the files above at other
speeds, with their own envelopes and filters (`src/engine/AudioSamples.ts`).

## Generated for Harocraft

`public/audio/rift/` (the bosses' roar, fall, blows and door, what weapons meet, chains, drips and more) and `public/audio/amb/citywind.mp3`
were generated for this game with a sound generator, and so were the glass,
the brass and the strokes in `public/audio/time/`; the bass in there was built
for it from those and from plain waves and noise.

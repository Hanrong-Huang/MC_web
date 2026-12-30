# Credits

Everything not listed here (textures, mobs, creature voices, sound effects,
synth instruments) is generated procedurally in code. The music itself is written for
this game (`src/engine/audio/pieces.ts`, `src/rifts/audio/`).

## Libraries

| Library | License | Use |
|---|---|---|
| [three.js](https://threejs.org/) | MIT | WebGL rendering |

## Audio samples (`public/audio/`, about 6 MB)

`scripts/fetch-samples.sh` fetches the originals, `scripts/bake-audio.py` paints
what is not a single recording, and `scripts/encode-samples.mjs` trims, tunes,
level-matches, fades and re-encodes everything as MP3. The game loads a folder
only when a piece of music or a place asks for it.

| Folder | Source | Author | License |
|---|---|---|---|
| `piano/` | [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) (velocity layer 6, via [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano)) | Alexander Holm | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `harp/` `cello/` `celli/` `strings/` `basses/` `spic/` `trem/` `flute/` `oboe/` `clarinet/` `horn/` `brass/` (tenor trombone), and in `drums/` the timpani and big mallet drum, in `metal/` the gong | [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE) | Versilian Studios / Sam Gossner | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bell/` (hand chimes) `celesta/` (glockenspiel) `glass/` (bowed vibraphone) `kalimba/` `ocarina/` `zither/` (dan tranh) `chimes/` (tubular bells) `clock/` (woodblock and anvil), and in `drums/` the bass and frame drums, in `metal/` the cymbal | [VCSL, Versilian Community Sample Library](https://github.com/sgossner/VCSL) | Versilian Studios / Sam Gossner and contributors | CC0 1.0 |
| `pad/` | made for this game by stretching VSCO 2 CE strings | | CC0 1.0 (source) |
| `choir/` | made for this game, all synthesis | | |
| `amb/` rain, roof, surf, waves, fire | the field recordings below, from the ESC-10 part of [ESC-50](https://github.com/karolpiczak/ESC-50) | collected by Karol J. Piczak | ESC-10: CC BY 3.0; each clip: CC0 1.0 |
| `amb/` wind, canopy, stream, cave, deep, embers | made for this game, all synthesis | | |

The piano samples are changed from the original (trimmed to 4–9 s, faded,
downmixed, 32 kHz MP3), and so are the field recordings (cut, mixed, looped,
filtered); the CC BY 3.0 attributions above cover that use.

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

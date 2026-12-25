# Voices

People say what they think: they greet you, moan about the rain, and shout when you nearly run them over. `src/ai/barks/` picks a line from `data/barks/`, plays it from where they stand and shows the subtitle.

## Hear them

<http://localhost:5173/dev/voices> lists every line. Click one to hear it, or play all lines of a voice.

## Let someone talk

Any folder can, through `src/engine/barks.ts`:

```ts
import { barks } from '../../engine/barks.ts';

barks.say(officer.entity, 'arrest');
```

They need a `transform`. If it is a `Person`, their role and sex decide on the voice. `say` returns whether they said it. It costs next to nothing, so call it whenever a line would fit. The rules are in one place:

- Something that matters more interrupts what someone is saying, and all small talk near by. At most four people talk at once, and only one makes small talk.
- Nobody repeats a line within 90 seconds, or five minutes for small talk, whoever said it. If every line that fits was said, they keep quiet. Guards and officers always say something.
- Beyond 13 metres nobody bothers, or 34 metres if they shout. Subtitles are for those a little closer.
- Someone who dies stops in the middle of a word.

`occasions.json` says for each occasion how much it `matters`, the `chance` that anyone says something, the `rest` in seconds until someone else may, and whether it is `loud`.

| Occasion | When |
| --- | --- |
| `greet` | The player walks up to someone, who has not said hello yet |
| `chat`, `phone`, `rain`, `gulls`, `rugby`, `place` | Nothing happens. Never while the player is wanted or in a vehicle |
| `bump`, `near`, `hurt` | The player runs into them, a vehicle just misses them, someone hits them |
| `crash`, `horn`, `blocked` | At the wheel |
| `theft` | The player takes their car |
| `panic`, `gunpoint`, `fight` | They run or hide, put their hands up, or hit back |
| `gawp`, `body`, `police` | They watch trouble, see a body, or ring the police |
| `warn`, `insist`, `report` | Guards: see [pedestrians.md](pedestrians.md#guards) |
| `arrest` | Officers: see [crime.md](crime.md) |

## Add or change a line

There are eight voices, one file each: `nan`, `bampy`, `lad`, `lass`, `grafter`, `mam`, `moaner` and `gossip`. A line is its text, or an object:

| Field | Meaning |
| --- | --- |
| `text` | No longer than 95 characters, and different from every other line |
| `hours` | Only from the first hour up to the second |
| `rain` | Only while it rains |
| `near` | Only near one of `places.json`: x, z and a radius in metres |
| `english` | The line is in Welsh, and this is what it means. The subtitle shows both |

Everyone in the game is invented, and so are shops and brands. Laugh with people, never at who they are.

Then run `npm run assets -- voices` and commit `assets/audio/voices/` too. It speaks only the lines that are new, at up to half a minute each. Until then a new line is a subtitle only, and a test fails.

The first run downloads 1.4 GB of recordings and 4 GB of speech models, and needs Python 3.11 or 3.12, FFmpeg and about 8 GB of free memory. If there is less, set `SPEAKERS=1`.

## How they are made

| Step | With |
| --- | --- |
| The voices | One recording each of eight people from Wales, from [Google's recordings of English dialects](https://www.openslr.org/83/) (CC BY-SA 4.0). `tools/voices/casting.json` says who is who |
| English | [Chatterbox](https://huggingface.co/ResembleAI/chatterbox) (MIT) reads the line in that voice, with more feeling if it is shouted |
| Welsh | [Piper's Bangor University voices](https://huggingface.co/rhasspy/piper-voices/tree/main/cy/cy_GB/bu_tts) (CC BY) say it, and Chatterbox gives it the voice |
| Check | [Whisper](https://huggingface.co/Systran/faster-whisper-small.en) (MIT) listens to English lines and writes down what it hears. If too little matches, the line is spoken again, up to four times, and the best is kept |

Chatterbox marks what it makes with a watermark that cannot be heard. The finished clips are CC BY-SA 4.0, because the voices are.

`tools/voices/build.ts` puts the clips of a voice into one `.bin`, and where each one is into `index.json`. The game loads all files at the start and keeps them compressed. It decodes a clip when it is said, which happens outside the main thread.

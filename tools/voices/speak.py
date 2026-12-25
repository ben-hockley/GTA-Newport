"""Speaks the lines that `build.ts` asks for, and listens to each one to check that every word is there.

    python speak.py <job.json>

The job is a list of takes: where to write the .wav, the text, the voice to copy and how to say it. Takes that are
written already are left alone, so a run that was stopped goes on where it was. Three speak at once, each on one core
and with 2 GB of memory of its own. Set SPEAKERS for more or fewer.
"""
import contextlib
import difflib
import io
import json
import multiprocessing
import os
import re
import sys
import zipfile
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ["TQDM_DISABLE"] = "1"
# Every line has another length, and plans for each would fill the memory.
os.environ.setdefault("ONEDNN_PRIMITIVE_CACHE_CAPACITY", "32")
os.environ.setdefault("LRU_CACHE_CAPACITY", "32")
os.environ.setdefault("MALLOC_ARENA_MAX", "2")

import librosa
import numpy as np
import soundfile
import torch
from chatterbox.tts import ChatterboxTTS
from faster_whisper import WhisperModel
from huggingface_hub import hf_hub_download

CHATTERBOX = ("ResembleAI/chatterbox", "5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18")
WHISPER = ("Systran/faster-whisper-small.en", "d1d751a5f8271d482d14ca55d9e2deeebbae577f")
PIPER = ("rhasspy/piper-voices", "6f75de497640247e030d7607ac2a5fe335b6f8e9", "cy/cy_GB/bu_tts/medium/cy_GB-bu_tts-medium.onnx")
RATE = 24000
# How much of a line has to be heard before it is good enough, and how often to try.
ALIKE, TRIES = 0.88, 4
NUMBERS = {"£4": "four pounds", "£80": "eighty quid", "11": "eleven", "200": "two hundred", "190": "one hundred and ninety", "300": "three hundred",
           "17": "seventeen", "30": "thirty", "12": "twelve", "10": "ten", "15": "fifteen", "18": "eighteen", "40": "forty", "2": "two", "8": "eight", "1": "one", "3": "three", "4": "four", "5": "five"}
# As the model has to read them to say them right. It has never heard of these.
SAID = {"cwtch": "kootch", "twp": "toop", "Magor": "Maygor"}

models = {}


def said(text):
    for word, sound in SAID.items():
        text = re.sub(rf"\b{word}\b", sound, text)
    return text


def plain(text):
    for number, words in NUMBERS.items():
        text = re.sub(rf"(?<!\w){re.escape(number)}(?!\w)", words, text)
    return re.sub(r"[^a-z]", "", said(text).lower())


def quick():
    """Newer processors work with half the digits in half the time, and nobody hears it."""
    return torch.autocast("cpu", torch.bfloat16) if models["quick"] else contextlib.nullcontext()


def load():
    parts = [hf_hub_download(CHATTERBOX[0], name, revision=CHATTERBOX[1]) for name in ("ve.safetensors", "t3_cfg.safetensors", "s3gen.safetensors", "tokenizer.json", "conds.pt")]
    models["speech"] = speech = ChatterboxTTS.from_local(Path(parts[0]).parent, "cpu")
    info = Path("/proc/cpuinfo")
    models["quick"] = info.exists() and "avx512_bf16" in info.read_text()
    if models["quick"]:
        # Once, and not again for every syllable.
        speech.t3.to(torch.bfloat16)
        speech.s3gen.flow.decoder.to(torch.bfloat16)
    words, sound = speech.t3.inference, speech.s3gen.flow.inference

    def quick_words(**options):
        with quick():
            return words(**options)

    def quick_sound(*args, **options):
        with quick():
            out = sound(*args, **options)
        return tuple(each.float() if torch.is_tensor(each) else each for each in out) if isinstance(out, tuple) else out.float()

    speech.t3.inference, speech.s3gen.flow.inference = quick_words, quick_sound


def reference(archives, name):
    """One recording out of the archive of its accent."""
    folder, file = name.split("/")
    with zipfile.ZipFile(Path(archives) / f"{folder}.zip") as archive:
        sound, _ = librosa.load(io.BytesIO(archive.read(file)), sr=RATE)
    sound, _ = librosa.effects.trim(sound, top_db=35)
    out = Path(archives) / f"{Path(file).stem}-{os.getpid()}.wav"
    soundfile.write(out, sound / np.abs(sound).max() * 0.8, RATE)
    return str(out)


def welsh(take):
    """The model speaks no Welsh. Another says it, and this one lends it the voice."""
    from piper import PiperVoice, SynthesisConfig
    if "welsh" not in models:
        model = hf_hub_download(PIPER[0], PIPER[2], revision=PIPER[1])
        hf_hub_download(PIPER[0], PIPER[2] + ".json", revision=PIPER[1])
        models["welsh"] = PiperVoice.load(model)
    piper = models["welsh"]
    speaker = piper.config.speaker_id_map[take["welsh"]]
    parts = [chunk.audio_float_array for chunk in piper.synthesize(take["text"], syn_config=SynthesisConfig(speaker_id=speaker, noise_scale=0.4, noise_w_scale=0.3))]
    rate = piper.config.sample_rate
    pause = np.zeros(int(rate * 0.12), dtype=np.float32)
    sound = librosa.resample(np.concatenate([each for part in parts for each in (part, pause)]), orig_sr=rate, target_sr=16000)
    speech = models["speech"]
    with torch.inference_mode():
        tokens, _ = speech.s3gen.tokenizer(torch.from_numpy(sound).float()[None])
        out, _ = speech.s3gen.inference(speech_tokens=tokens, ref_dict=speech.conds.gen)
    return out.squeeze(0).float().numpy(), 1.0, "(Welsh)"


def english(take):
    speech = models["speech"]
    if "ear" not in models:
        models["ear"] = WhisperModel(WHISPER[0], revision=WHISPER[1], device="cpu", compute_type="int8", cpu_threads=1)
    wanted = plain(take["text"])
    best = (np.zeros(1), -1.0, "")
    for attempt in range(TRIES):
        torch.manual_seed(take["seed"] + attempt * 1000)
        with contextlib.redirect_stderr(io.StringIO()):
            sound = speech.generate(said(take["text"]), exaggeration=take["exaggeration"], cfg_weight=take["guidance"])[0].float().numpy()
        parts, _ = models["ear"].transcribe(librosa.resample(sound, orig_sr=RATE, target_sr=16000), beam_size=3, word_timestamps=True)
        words = [word for part in parts for word in part.words]
        heard = "".join(word.word for word in words).strip()
        alike = difflib.SequenceMatcher(None, wanted, plain(heard), autojunk=False).ratio()
        if words:
            # Now and then it goes on after the last word with a sigh, or something worse.
            end = int((words[-1].end + 0.35) * RATE)
            sound = sound[:end]
        # Nobody talks this fast, or takes this long.
        pace = len(wanted) / (len(sound) / RATE)
        if not 5 < pace < 26:
            alike -= 0.2
        if alike > best[1]:
            best = (sound, alike, heard)
        if alike >= ALIKE:
            break
    return best


def finish(sound):
    """Without silence round it, rumble below it, or one line being louder than the next."""
    sound = librosa.effects.preemphasis(sound, coef=0.15)
    sound, _ = librosa.effects.trim(sound, top_db=38, frame_length=1024, hop_length=128)
    loud = librosa.feature.rms(y=sound, frame_length=1024, hop_length=256)[0]
    level = np.sqrt(np.mean(loud[loud > loud.max() * 0.15] ** 2))
    sound = np.tanh(sound * (0.16 / level) * 0.9) / 0.9
    sound = sound * min(1, 0.89 / np.abs(sound).max())
    edge = int(RATE * 0.02)
    sound[:edge // 4] *= np.linspace(0, 1, edge // 4)
    sound[-edge:] *= np.linspace(1, 0, edge)
    return np.concatenate([np.zeros(edge // 4), sound, np.zeros(edge)])


def work(archives, queue, count):
    torch.set_num_threads(count)
    now = None
    while (take := queue.get()) is not None:
        out = Path(take["out"])
        if out.exists():
            continue
        speech = models["speech"]
        if now != take["reference"]:
            now = take["reference"]
            voice = reference(archives, now)
            speech.prepare_conditionals(voice)
            os.remove(voice)
        sound, alike, heard = welsh(take) if take.get("welsh") else english(take)
        part = out.with_suffix(".part.wav")
        soundfile.write(part, finish(sound), RATE, subtype="PCM_16")
        out.with_suffix(".json").write_text(json.dumps({"text": take["text"], "heard": heard, "alike": round(alike, 2)}))
        part.replace(out)
        print(f"{alike:.2f}  {take['text']}" + ("" if alike >= ALIKE else f"   <- {heard}"), flush=True)


def main():
    job = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    takes = [take for take in job["takes"] if not Path(take["out"]).exists()]
    if not takes:
        return
    load()
    cores = os.cpu_count() or 1
    # Forked, so that all of them share the models' memory. Windows cannot, and does one at a time.
    forks = "fork" in multiprocessing.get_all_start_methods() and sys.platform == "linux"
    context = multiprocessing.get_context("fork" if forks else None)
    queue = context.Queue()
    for take in takes:
        queue.put(take)
    count = int(os.environ.get("SPEAKERS", min(cores, 3))) if forks else 1
    for _ in range(count):
        queue.put(None)
    if not forks:
        work(job["archives"], queue, cores)
        return
    workers = [context.Process(target=work, args=(job["archives"], queue, 1)) for _ in range(count)]
    for each in workers:
        each.start()
    for each in workers:
        each.join()
    if any(each.exitcode for each in workers):
        sys.exit("a voice stopped before it was done")


if __name__ == "__main__":
    main()

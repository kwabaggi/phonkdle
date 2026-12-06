#!/usr/bin/env python3
"""
Cut every song down to a short clip and build clips/playlist.json for PHONKDLE.

Usage:
  python3 make_clips.py --songs "/path/to/your/songs" --csv phonk_playlist.csv --out clips

Needs ffmpeg installed (https://ffmpeg.org). Run it once; re-run after adding songs.
"""
import argparse, csv, json, re, subprocess, sys, unicodedata
from pathlib import Path

EXT = {'.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.opus', '.mp4'}


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--songs', required=True, help='folder with your audio files (searched recursively)')
    ap.add_argument('--csv', default='phonk_playlist.csv', help='title,artist,year,bpm file')
    ap.add_argument('--out', default='clips', help='output folder')
    ap.add_argument('--seconds', type=float, default=13, help='clip length (game plays up to 12s)')
    ap.add_argument('--bitrate', default='96k')
    a = ap.parse_args()

    files = [p for p in Path(a.songs).expanduser().rglob('*') if p.suffix.lower() in EXT and not p.name.startswith('.')]
    if not files:
        sys.exit(f'No audio files found in {a.songs}')
    exact, loose = {}, []
    for p in files:
        stem = p.stem
        k = norm(stem)
        k2 = norm(re.sub(r'^\s*\d+[\s._-]+', '', stem))  # drop leading track number
        exact.setdefault(k, p)
        exact.setdefault(k2, p)
        loose.append((k2, p))

    def find(title):
        t = norm(title)
        if not t:
            return None
        if t in exact:
            return exact[t]
        best, bd = None, 10**9
        for k, p in loose:
            if t in k or k in t:
                d = abs(len(k) - len(t))
                if d < bd:
                    best, bd = p, d
        return best

    rows = list(csv.DictReader(open(a.csv, encoding='utf-8-sig')))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    playlist, missing, failed = [], [], []

    for i, r in enumerate(rows, 1):
        title = (r.get('title') or '').strip()
        src = find(title)
        if not src:
            missing.append(title)
            continue
        name = f'{i:03d}.mp3'
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-t', str(a.seconds), '-vn',
               '-map_metadata', '-1', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', a.bitrate,
               str(out / name)]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            failed.append((title, res.stderr.strip().splitlines()[-1] if res.stderr.strip() else 'ffmpeg error'))
            continue
        playlist.append({'title': title, 'artist': (r.get('artist') or '').strip(),
                         'year': int(r['year']) if (r.get('year') or '').isdigit() else 0,
                         'bpm': int(float(r['bpm'])) if (r.get('bpm') or '').replace('.', '', 1).isdigit() else 0,
                         'file': name})
        print(f'[{i}/{len(rows)}] {title}  <-  {src.name}')

    (out / 'playlist.json').write_text(json.dumps(playlist, ensure_ascii=False, indent=1), encoding='utf-8')
    total = sum(p.stat().st_size for p in out.glob('*.mp3')) / 1e6
    print(f'\nDone: {len(playlist)} clips, {total:.1f} MB -> {out}/playlist.json')
    if missing:
        print('\nNo audio file found for:', *missing, sep='\n  - ')
    if failed:
        print('\nffmpeg failed (protected/DRM files?):', *[f'{t}: {e}' for t, e in failed], sep='\n  - ')


if __name__ == '__main__':
    main()

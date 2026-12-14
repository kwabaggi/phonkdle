#!/usr/bin/env python3
"""
Cut every song down to a short clip, pull out the cover art, and build clips/playlist.json for PHONKDLE.

Usage:
  python3 make_clips.py --songs "/path/to/your/songs" --csv phonk_playlist.csv --out clips

Needs ffmpeg installed (https://ffmpeg.org).
Re-running is fast: clips that already exist are kept (use --force to re-encode them).
Covers are read from the artwork embedded in your audio files. If some songs have none,
put image files named after the songs in a folder and pass --covers-dir "/path/to/images".
Use --no-covers to skip the cover round entirely.
Use --full to also export the complete songs (clips/full/NNN.mp3) for the Listen tab.
"""
import argparse, csv, difflib, json, re, shutil, subprocess, sys, unicodedata
from pathlib import Path

EXT = {'.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.opus', '.mp4'}
IMG = {'.jpg', '.jpeg', '.png', '.webp'}


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', s)


FEAT = re.compile(r'[\(\[]\s*(?:feat|ft|featuring|with|prod)\b[^\)\]]*[\)\]]', re.I)


def core(s):
    """Normalise a title or file name; '(feat. X)' parts are ignored so they can't block a match."""
    return norm(FEAT.sub(' ', s))


def make_finder(paths):
    exact, loose = {}, []
    for p in paths:
        stem = re.sub(r'^\s*\d+[\s._-]+', '', p.stem)  # drop a leading track number
        for k in {core(p.stem), core(stem)}:
            exact.setdefault(k, p)
        loose.append((core(stem), p))

    def find(title):
        t = core(title)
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
        if best:
            return best
        # last resort: close spelling (but never mix up a "slowed" version with the original)
        best, br = None, 0.0
        for k, p in loose:
            if ('slowed' in k) != ('slowed' in t):
                continue
            r = difflib.SequenceMatcher(None, t, k).ratio()
            if r > br:
                best, br = p, r
        return best if br >= 0.8 else None

    def suggest(title):
        t = core(title)
        scored = sorted(loose, key=lambda kp: -difflib.SequenceMatcher(None, t, kp[0]).ratio())[:3]
        return [p.name for _, p in scored]

    find.suggest = suggest
    return find


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, **kw)


def square_cover(src, dst, size=360):
    """Write a square JPEG of the first picture in src (audio with artwork, or an image). True on success."""
    r = run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-an', '-frames:v', '1',
             '-vf', f'scale={size}:{size}:force_original_aspect_ratio=increase,crop={size}:{size}',
             '-q:v', '4', str(dst)])
    return r.returncode == 0 and Path(dst).exists() and Path(dst).stat().st_size > 0


def fingerprint(img):
    """16x16 colour thumbnail, used to tell whether two covers show the same artwork."""
    r = run(['ffmpeg', '-v', 'error', '-i', str(img), '-vf', 'scale=16:16,format=rgb24',
             '-frames:v', '1', '-f', 'rawvideo', '-'])
    return r.stdout if r.returncode == 0 and len(r.stdout) == 768 else None


def same_art(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / 768 < 10


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--songs', required=True, help='folder with your audio files (searched recursively)')
    ap.add_argument('--csv', default='phonk_playlist.csv', help='title,artist,year,quarter,bpm file')
    ap.add_argument('--out', default='clips', help='output folder')
    ap.add_argument('--seconds', type=float, default=13, help='clip length (game plays up to 12s)')
    ap.add_argument('--bitrate', default='96k')
    ap.add_argument('--force', action='store_true', help='re-encode clips that already exist')
    ap.add_argument('--covers-dir', help='optional folder of cover images named after the songs')
    ap.add_argument('--no-covers', action='store_true', help='skip cover art')
    ap.add_argument('--full', action='store_true', help='also export the full-length songs for the Listen tab')
    ap.add_argument('--full-bitrate', default='96k', help='bitrate for the full songs (default 96k, about 2 MB per 3 minutes)')
    a = ap.parse_args()

    files = [p for p in Path(a.songs).expanduser().rglob('*') if p.suffix.lower() in EXT and not p.name.startswith('.')]
    if not files:
        sys.exit(f'No audio files found in {a.songs}')
    find = make_finder(files)
    find_img = None
    if a.covers_dir:
        find_img = make_finder([p for p in Path(a.covers_dir).expanduser().rglob('*') if p.suffix.lower() in IMG])

    rows = list(csv.DictReader(open(a.csv, encoding='utf-8-sig')))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    cdir = out / 'covers'
    if not a.no_covers:
        if cdir.exists():
            shutil.rmtree(cdir)
        cdir.mkdir()
    playlist, missing, failed, nocover = [], [], [], []
    groups = []  # (fingerprint, 'covers/xxx.jpg'): songs showing the same artwork share one file
    tmp = out / '_cover_tmp.jpg'

    for i, r in enumerate(rows, 1):
        title = (r.get('title') or '').strip()
        src = find(title)
        if not src:
            missing.append(title)
            continue
        name = f'{i:03d}.mp3'
        res = None
        if a.force or not (out / name).exists():
            res = run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-t', str(a.seconds), '-vn',
                       '-map_metadata', '-1', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', a.bitrate,
                       str(out / name)], text=True)
        if res is not None and res.returncode != 0:
            failed.append((title, (res.stderr or 'ffmpeg error').strip().splitlines()[-1]))
            continue

        full = ''
        if a.full:
            fdir = out / 'full'
            fdir.mkdir(exist_ok=True)
            fp = fdir / name
            if a.force or not fp.exists():
                r2 = run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-vn', '-map_metadata', '-1', '-ac', '2', '-ar', '44100',
                          '-c:a', 'libmp3lame', '-b:a', a.full_bitrate, str(fp)], text=True)
                if r2.returncode != 0:
                    failed.append((title + ' (full song)', (r2.stderr or 'ffmpeg error').strip().splitlines()[-1]))
                else:
                    full = f'full/{name}'
            else:
                full = f'full/{name}'

        cover = ''
        if not a.no_covers:
            ok = square_cover(src, tmp)
            if not ok and find_img:
                img = find_img(title)
                ok = bool(img) and square_cover(img, tmp)
            if ok:
                fp = fingerprint(tmp)
                hit = next((g for g in groups if fp and g[0] and same_art(fp, g[0])), None)
                if hit:
                    cover = hit[1]
                else:
                    cover = f'covers/{i:03d}.jpg'
                    shutil.copy(tmp, out / cover)
                    groups.append((fp, cover))
            else:
                nocover.append(title)

        playlist.append({'title': title, 'artist': (r.get('artist') or '').strip(),
                         'year': int(r['year']) if (r.get('year') or '').isdigit() else 0,
                         'q': int(r['quarter']) if (r.get('quarter') or '').isdigit() else 0,
                         'bpm': int(float(r['bpm'])) if (r.get('bpm') or '').replace('.', '', 1).isdigit() else 0,
                         'file': name, 'cover': cover, 'full': full})
        print(f'[{i}/{len(rows)}] {title}  <-  {src.name}' + (f'  [{cover}]' if cover else ''))

    tmp.unlink(missing_ok=True)
    (out / 'playlist.json').write_text(json.dumps(playlist, ensure_ascii=False, indent=1), encoding='utf-8')
    mb = sum(p.stat().st_size for p in out.rglob('*') if p.is_file() and p.suffix in ('.mp3', '.jpg')) / 1e6
    print(f'\nDone: {len(playlist)} clips, {len(groups)} different covers, {mb:.1f} MB -> {out}/playlist.json')
    if not a.no_covers and len(groups) < 6:
        print('NOTE: fewer than 6 different covers, so the cover round will be skipped in the game.')
    if missing:
        print('\nNo audio file found for:')
        for t in missing:
            print(f'  - {t}\n      closest file names: ' + ' | '.join(find.suggest(t)))
    if failed:
        print('\nffmpeg failed (protected/DRM files?):', *[f'{t}: {e}' for t, e in failed], sep='\n  - ')
    if nocover:
        print(f'\nNo cover art found for {len(nocover)} songs (they skip the cover round):', *nocover[:15], sep='\n  - ')


if __name__ == '__main__':
    main()
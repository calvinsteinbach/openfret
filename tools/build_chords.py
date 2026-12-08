"""Baut public/chords.json aus data/chords-db (chords-db von David Rubert, MIT-Lizenz).
Kompaktes Format: {instrument: {"strings":n, "tuning":[midi], "chords": {"<Grundton 0-11>|<suffix>": [[frets, fingers, baseFret, barres], ...]}}}"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'data', 'chords-db'), os.path.join(ROOT, 'public', 'chords.json')
PC = {'C':0,'C#':1,'Csharp':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'Fsharp':6,'Gb':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11}
NOTE = {'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def midi(n):
    name, octv = n[:-1], int(n[-1]); return 12 * (octv + 1) + PC[name]
def main():
    out = {}
    for inst in ('guitar', 'ukulele'):
        d = json.load(open(os.path.join(SRC, inst + '.json'), encoding='utf-8'))
        chords = {}
        for key, lst in d['chords'].items():
            for c in lst:
                k = f"{PC[key]}|{c['suffix']}"
                chords[k] = [[p['frets'], p.get('fingers', []), p.get('baseFret', 1), p.get('barres', [])] for p in c['positions']]
        out[inst] = {'strings': d['main']['strings'], 'tuning': [midi(n) for n in d['tunings']['standard']], 'suffixes': d['suffixes'], 'chords': chords}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), separators=(',', ':'))
    print('chords.json', os.path.getsize(OUT), 'Bytes')
if __name__ == '__main__':
    main()

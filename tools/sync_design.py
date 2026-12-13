"""Übernimmt die erzeugten Dateien aus dem Design-Repo (opensuite-design) fest in public/design/.
Aufruf: python3 -I tools/sync_design.py PFAD_ZUM_DESIGN_REPO
Die Dateien werden eingecheckt und stehen in public/design/VERSION (Commit des Design-Repos). So baut OpenFret reproduzierbar ohne Netz,
und eine neue Design-Version kommt nur durch einen bewussten Commit hinein."""
import os, shutil, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(ROOT, 'public', 'design')

def git(repo, *a):
    return subprocess.run(['git', *a], cwd=repo, capture_output=True, text=True, check=True).stdout.strip()

def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    repo = os.path.abspath(sys.argv[1])
    if git(repo, 'status', '--porcelain'):
        raise SystemExit('Das Design-Repo hat uncommittete Änderungen. Erst committen, sonst ist VERSION nicht nachvollziehbar.')
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, '-I', os.path.join(repo, 'tools', 'build.py'), '--out', tmp], check=True)
        os.makedirs(DEST, exist_ok=True)
        for f in ('tokens.css', 'glass.css', 'components.css'):
            shutil.copy(os.path.join(tmp, f), os.path.join(DEST, f))
    rev = git(repo, 'rev-parse', 'HEAD')
    when = git(repo, 'show', '-s', '--format=%cs', 'HEAD')
    with open(os.path.join(DEST, 'VERSION'), 'w', encoding='utf-8') as f:
        f.write(f'opensuite-design {rev} ({when})\n')
    print('Design übernommen:', rev[:7], when)

if __name__ == '__main__':
    main()

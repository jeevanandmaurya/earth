"""base.bin for the scripts here: plain() gives its maps one after another, pack() writes them. The packed layout is known to web/src/basefile.js alone (tools/base.mjs, needs node).
Plain, all 3600 x 1800, row 0 north, low byte first: height i2 (sign x sqrt|m| x 8), relief u1, climate u1, water level i2, 12 x 180 x 360 i1 temperature, rock u1, zone u1, glacier u1, then volcanoes and reefs."""
import os, subprocess, sys, tempfile
TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'base.mjs'); N = 3600 * 1800; ATLAS = 6 * N + 12 * 360 * 180
def run(how, f, path): return subprocess.run(['node', TOOL, how, f] + ([os.path.abspath(path)] if path else []), check=True)
def plain(path=None):
    """path: another base.bin than the app's, also one of the layout before December 2026"""
    with tempfile.TemporaryDirectory() as d: f = os.path.join(d, 'plain'); run('plain', f, path); return open(f, 'rb').read()
def pack(b, path=None):
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'plain'); open(f, 'wb').write(b); run('pack', f, path)

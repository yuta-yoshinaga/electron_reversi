#!/usr/bin/env bash
# Windows cannot build the installer here, so check the installer settings and CI invocation.
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
python3 -I - "$ROOT" <<'PY'
import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
ps = (root / 'tests/windows-installer.ps1').read_bytes().decode('ascii').replace('\r\n', '\n')
assert "'/NOCLOSEAPPLICATIONS'" in ps, 'installer tests must prevent closing programs'
comment = '# A program of the CI machine sometimes holds the new exe. The installer would close it, and then the whole machine stops responding.\n# So the installer must not close any program here.\nfunction Run('
assert comment in ps, 'explain why Run disables closing programs'

raw = (root / 'installer/reversi.iss').read_bytes()
assert raw.isascii(), 'the .iss file must remain ASCII'
iss = raw.decode('ascii').replace('\r\n', '\n')
assert '; Only tests use "no": on a CI machine, closing another program can freeze the machine.\n#ifndef CloseApps\n  #define CloseApps "yes"\n#endif' in iss
assert 'CloseApplications={#CloseApps}' in iss

workflow = (root / '.github/workflows/windows-installer.yml').read_text()
lines = workflow.splitlines()
no_lines = [line for line in lines if '"/DCloseApps=no"' in line]
assert len(no_lines) == 1, f'no must be passed on exactly one ISCC line: {no_lines}'
assert '"/DAppVersion=99.0.0"' in no_lines[0] and 'ISCC.exe' in no_lines[0], no_lines[0]
assert not any('"/DCloseApps=no"' in line for line in lines if '99.0.0' not in line)
assert len([line for line in lines if '"/DAppVersion=99.0.0"' in line and 'ISCC.exe' in line]) == 1
PY

"""Snapshot locations outside .tools/audio-perception that provisioning could touch.

Run with any system Python: python -I -B external_state.py OUT.json
On the M0001 host Git Bash and PowerShell (started by the agent app) saw different
AppData contents, so take the snapshot from each shell you use.
"""
import json, os, sys, winreg
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def tree(path):
    path = Path(os.path.expandvars(path))
    if not path.exists():
        return {"exists": False}
    files = bytes_ = 0
    for root, _dirs, names in os.walk(path):  # does not follow links
        for n in names:
            try:
                bytes_ += os.lstat(os.path.join(root, n)).st_size
                files += 1
            except OSError:
                pass
    return {"exists": True, "files": files, "bytes": bytes_, "top": sorted(os.listdir(path))}


def reg_keys(hive, key):
    out = []
    try:
        with winreg.OpenKey(hive, key) as h:
            for i in range(winreg.QueryInfoKey(h)[0]):
                sub = key + "\\" + winreg.EnumKey(h, i)
                out += [sub] + reg_keys(hive, sub)
    except OSError:
        pass
    return out


def reg_value(hive, key, name):
    try:
        with winreg.OpenKey(hive, key) as h:
            return winreg.QueryValueEx(h, name)[0]
    except OSError:
        return None


state = {
    "hf_cache": tree(r"%USERPROFILE%\.cache\huggingface"),
    "torch_cache": tree(r"%USERPROFILE%\.cache\torch"),
    "uv_cache": tree(r"%LOCALAPPDATA%\uv\cache"),
    "uv_data": tree(r"%APPDATA%\uv"),
    "local_bin": tree(r"%USERPROFILE%\.local\bin"),
    "python_registry": reg_keys(winreg.HKEY_CURRENT_USER, r"Software\Python"),
    "user_path": reg_value(winreg.HKEY_CURRENT_USER, "Environment", "Path"),
    "machine_path": reg_value(winreg.HKEY_LOCAL_MACHINE,
                              r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment", "Path"),
    "m0001_venv": tree(REPO / ".tools" / "venv"),
    "m0001_python": tree(REPO / ".tools" / "python"),
    "m0001_uv_cache": tree(REPO / ".tools" / "uv-cache"),
    "tools_top": sorted(n for n in os.listdir(REPO / ".tools") if n != "audio-perception"),
}
Path(sys.argv[1]).write_text(json.dumps(state, indent=1), encoding="utf-8")

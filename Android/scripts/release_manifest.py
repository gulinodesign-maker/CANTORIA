import hashlib, json, pathlib, re, sys
release_path, apk_path, dest_path = map(pathlib.Path, sys.argv[1:])
r = json.loads(release_path.read_text())
version, build = r["version"], r["build"]
assert isinstance(version, str) and re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,2}", version)
assert isinstance(build, int) and not isinstance(build, bool) and 1 <= build <= 2100000000
assert apk_path.is_file() and 0 < apk_path.stat().st_size <= 100 * 1024 * 1024
base = "https://github.com/gulinodesign-maker/CANTORIA/releases/download/"
manifest = {"version": version, "build": build, "package": "it.gulinodesign.cantoria",
            "url": f"{base}android-v{version}-b{build}/Cantoria.apk",
            "sha256": hashlib.sha256(apk_path.read_bytes()).hexdigest()}
dest_path.write_text(json.dumps(manifest, separators=(",", ":")) + "\n")

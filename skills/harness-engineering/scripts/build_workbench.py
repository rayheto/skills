#!/usr/bin/env python3
"""Build an offline single-file Feature Map Architecture Workbench from a clean unpacked skill
and an external project assets directory — without modifying any generic template source files.

Expected external project assets layout:
  <assets_dir>/
    data/
      feature-map.json          (required)
      harness-audit.json        (optional)
      architecture.json         (optional)
      decisions.json            (optional)
      design-assets.json        (optional)
    extensions/                 (optional; *.tsx modules exporting EXTENSION_ANIMATIONS)
"""
from __future__ import annotations

import argparse
import os
from datetime import datetime, timezone
import hashlib
import json
import shutil
import subprocess
import sys
sys.dont_write_bytecode = True
import tempfile
from pathlib import Path

from validate_workbench_data import validate_data_dir

MAX_SINGLEFILE_BYTES = 512 * 1024


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def hash_generic_template_sources(template_dir: Path) -> dict[str, str]:
    """Hash every generic template file outside src/data and src/extensions."""
    digests: dict[str, str] = {}
    for p in sorted(template_dir.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(template_dir).as_posix()
        if rel.startswith(("node_modules/", "dist/", ".vite/", "src/data/", "src/extensions/")):
            continue
        digests[rel] = sha256_file(p)
    return digests


def combined_digest(digests: dict[str, str]) -> str:
    h = hashlib.sha256()
    for rel, dig in sorted(digests.items()):
        h.update(f"{rel}:{dig}\n".encode("utf-8"))
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build offline single-file workbench from clean skill template + external project assets."
    )
    parser.add_argument(
        "--skill-root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Path to unpacked harness-engineering skill root.",
    )
    parser.add_argument(
        "--assets",
        type=Path,
        required=True,
        help="Path to external project assets directory containing data/ and optional extensions/.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        required=True,
        help="Output directory where index.html and build-manifest.json will be written.",
    )
    parser.add_argument(
        "--node-modules",
        type=Path,
        default=None,
        help="Optional existing node_modules directory to symlink (offline lock reuse).",
    )
    parser.add_argument(
        "--require-full-feature-arch-coverage",
        action="store_true",
        help="Fail build if any feature in feature-map.json lacks an architecture link.",
    )
    parser.add_argument(
        "--keep-workdir",
        type=Path,
        default=None,
        help="Optional directory to preserve the staged build workspace (without node_modules).",
    )
    args = parser.parse_args()

    skill_root = args.skill_root.resolve()
    template_dir = skill_root / "assets" / "feature-map-template"
    assets_dir = args.assets.resolve()
    data_src = assets_dir / "data" if (assets_dir / "data").is_dir() else assets_dir
    ext_src = assets_dir / "extensions"

    if not template_dir.is_dir():
        print(f"FAIL: template directory not found: {template_dir}", file=sys.stderr)
        return 2
    if not (data_src / "feature-map.json").is_file():
        print(f"FAIL: missing feature-map.json in {data_src}", file=sys.stderr)
        return 2

    # 1. Validate project data before building
    val = validate_data_dir(
        data_src,
        require_full_feature_arch_coverage=args.require_full_feature_arch_coverage,
    )
    if not val.ok:
        print(f"FAIL: data validation failed for {data_src}:", file=sys.stderr)
        for iss in val.issues:
            print(f"  [{iss.code}] {iss.location}: {iss.message}", file=sys.stderr)
        return 1

    before_hashes = hash_generic_template_sources(template_dir)
    before_combined = combined_digest(before_hashes)

    with tempfile.TemporaryDirectory(prefix="workbench-build-") as td:
        work = Path(td) / "app"
        shutil.copytree(
            template_dir,
            work,
            ignore=shutil.ignore_patterns("node_modules", "dist", ".vite"),
        )

        # Replace template example data with project data only
        work_data = work / "src" / "data"
        shutil.rmtree(work_data)
        work_data.mkdir(parents=True, exist_ok=True)
        copied_data: list[str] = []
        for jf in sorted(data_src.glob("*.json")):
            shutil.copy2(jf, work_data / jf.name)
            copied_data.append(jf.name)

        # Copy optional project animation extensions without editing generic template source
        work_ext = work / "src" / "extensions"
        shutil.rmtree(work_ext)
        work_ext.mkdir(parents=True, exist_ok=True)
        copied_exts: list[str] = []
        if ext_src.is_dir():
            for ef in sorted(ext_src.glob("*.tsx")):
                shutil.copy2(ef, work_ext / ef.name)
                copied_exts.append(ef.name)

        # Verify generic frontend source files were untouched
        staged_hashes = hash_generic_template_sources(work)
        staged_combined = combined_digest(staged_hashes)
        if staged_combined != before_combined:
            print("FAIL: generic template source hash drifted during staging!", file=sys.stderr)
            return 1

        if args.node_modules is not None:
            nm = args.node_modules.resolve()
            if not nm.is_dir():
                print(f"FAIL: --node-modules not found: {nm}", file=sys.stderr)
                return 2
            (work / "node_modules").symlink_to(nm)
        else:
            inst = subprocess.run(["npm", "install"], cwd=work, capture_output=True, text=True)
            if inst.returncode != 0:
                print("FAIL: npm install failed:\n" + inst.stdout + inst.stderr, file=sys.stderr)
                return 1

        package = json.loads((work / "package.json").read_text(encoding="utf-8"))
        revision = json.loads((work_data / "feature-map.json").read_text(encoding="utf-8"))["project"].get("revision")
        built_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
        build = subprocess.run(["npm", "run", "build"], cwd=work, capture_output=True, text=True,
                               env={**os.environ, "VITE_WORKBENCH_BUILT_AT": built_at})
        if build.returncode != 0:
            print("FAIL: npm run build failed:\n" + build.stdout + build.stderr, file=sys.stderr)
            return 1

        dist_html = work / "dist" / "index.html"
        if not dist_html.is_file() or dist_html.stat().st_size == 0:
            print("FAIL: dist/index.html missing or empty", file=sys.stderr)
            return 1

        out_dir = args.out.resolve()
        out_dir.mkdir(parents=True, exist_ok=True)
        out_html = out_dir / "index.html"
        shutil.copy2(dist_html, out_html)

        if args.keep_workdir is not None:
            kw = args.keep_workdir.resolve()
            if kw.exists():
                shutil.rmtree(kw)
            shutil.copytree(work, kw, ignore=shutil.ignore_patterns("node_modules"))

        size_bytes = out_html.stat().st_size
        html_sha = sha256_file(out_html)
        manifest = {
            "skill_version": package["skillVersion"],
            "template_version": package["version"],
            "project_revision": revision or None,
            "built_at": built_at,
            "template_source_sha256": before_combined,
            "template_source_files_count": len(before_hashes),
            "frontend_source_modified": False,
            "data_files": copied_data,
            "extension_files": copied_exts,
            "output_html": out_html.name,
            "output_bytes": size_bytes,
            "under_512kb": size_bytes <= MAX_SINGLEFILE_BYTES,
            "output_sha256": html_sha,
        }
        (out_dir / "build-manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        status_note = "OK (<= 512 KB)" if size_bytes <= MAX_SINGLEFILE_BYTES else "WARN (> 512 KB)"
        print(
            f"PASS: built {out_html} ({size_bytes} bytes, {status_note}, "
            f"sha256={html_sha[:16]}..., template_sha256={before_combined[:16]}...)"
        )
        return 0


if __name__ == "__main__":
    sys.exit(main())

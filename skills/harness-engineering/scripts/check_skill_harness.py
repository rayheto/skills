#!/usr/bin/env python3
"""Harness gate for the distributable `harness-engineering` skill itself.

Rules (each failure prints [RULE] location: reason -> actionable fix):
  S1  Distributability hygiene: no personal paths (Linux/macOS/Windows), RFC1918 private IPs,
      tokens/secrets, optional user-supplied `--deny-pattern`/`--deny-file` terms, or build/
      dependency artifact directories (`node_modules/`, `dist/`, `.vite/`).
  S2  Skill metadata & link integrity: valid SKILL.md YAML frontmatter (LF or CRLF), non-empty
      agents/openai.yaml fields, and zero broken or root-escaping local Markdown links.
  S3  Pyramid & rubric consistency: canonical 5-layer inverted pyramid, 6 color badges,
      0%-100% trust anchors, and no legacy contradictory bans across all skill docs.
  S4  React template & schema integrity: all required template files, JSON schemas, validator and
      build scripts, safe typecheck script, valid JSON data contracts (including dangling refs,
      duplicate IDs, stale evidence, improper promotion), and CUSTOM_ANIMATION_REGISTRY checks.
  S5  Self-test (`--self-test`): injects deliberate faults into temporary copies to prove S1-S4
      detect target errors without false positives on the real skill.
"""
from __future__ import annotations

import argparse
from collections.abc import Callable
import json
import re
import shutil
import subprocess
import sys
sys.dont_write_bytecode = True
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from validate_workbench_data import validate_data_dir

REQUIRED_PYRAMID_LAYERS = [
    "codebase",
    "static-analysis",
    "verification",
    "prose",
    "human-review",
]

REQUIRED_PYRAMID_TEXT_TOKENS = [
    "how do i trust my agents more?",
    "the poteto pyramid",
    "codebase",
    "static analysis",
    "verification",
    "prose",
    "human",
    "review",
    "cost",
    "@poteto",
]

REQUIRED_COLOR_BADGES = ["🟢", "🔵", "🟡", "🟠", "🔴", "⚪"]

FORBIDDEN_ARTIFACT_DIRS = {"node_modules", "dist", ".vite", "__pycache__"}

FORBIDDEN_CONTENT_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"/home/[a-zA-Z0-9_.-]+/"), "包含本机 Linux 个人路径"),
    (re.compile(r"/Users/[a-zA-Z0-9_.-]+/"), "包含本机 macOS 个人路径"),
    (re.compile(r"[A-Za-z]:\\+Users\\+"), "包含本机 Windows 个人路径"),
    (re.compile(r"\.cache/[A-Za-z0-9_./-]+"), "引用了本地临时缓存路径"),
    (
        re.compile(
            r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}"
            r"|192\.168\.\d{1,3}\.\d{1,3}"
            r"|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b"
        ),
        "包含 RFC1918 私网 IP 地址",
    ),
    (re.compile(r'auth\.token\s*=\s*"[^"]+"'), "疑似包含认证令牌"),
    (re.compile(r"\b(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b"), "疑似包含 API 密钥"),
    (re.compile(r"Bearer\s+[A-Za-z0-9._-]{20,}"), "疑似包含 Bearer 凭据"),
    (re.compile(r'(?i)(?:api[_-]?key|secret[_-]?key)\s*[:=]\s*["\'][^"\']{8,}["\']'), "疑似包含明文密钥配置"),
]

LEGACY_CONTRADICTION_PATTERNS = [
    (re.compile(r"不对项目打总分"), "与 0%–100% 信任度百分比规范矛盾"),
    (re.compile(r"不用一个总分[^。\n]*宣告可信"), "与 0%–100% 信任度百分比规范矛盾"),
]

TEXT_SUFFIXES = {
    ".md", ".yaml", ".yml", ".json", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".css", ".html", ".py", ".sh", ".svg", ".toml", ".env",
}

FENCED_CODE_RE = re.compile(r"```.*?```", flags=re.DOTALL)


@dataclass
class Finding:
    rule: str
    location: str
    message: str
    fix: str


@dataclass
class Report:
    findings: list[Finding] = field(default_factory=list)

    def error(self, rule: str, location: str, message: str, fix: str) -> None:
        self.findings.append(Finding(rule=rule, location=location, message=message, fix=fix))

    @property
    def ok(self) -> bool:
        return len(self.findings) == 0


def rel(root: Path, path: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def is_scannable_text(path: Path) -> bool:
    return path.suffix.lower() in TEXT_SUFFIXES or path.name.startswith(".env")


def check_s1_hygiene(root: Path, rep: Report, extra_patterns: list[tuple[re.Pattern[str], str]] | None = None) -> None:
    patterns = list(FORBIDDEN_CONTENT_PATTERNS) + (extra_patterns or [])
    for path in sorted(root.rglob("*")):
        if path.is_dir() and path.name in FORBIDDEN_ARTIFACT_DIRS:
            rep.error(
                "S1",
                rel(root, path),
                f"分发目录包含构建或依赖产物目录 `{path.name}`",
                f"删除 `{rel(root, path)}`，保持 skill 分发包仅含源码与文档。",
            )
            continue
        if not path.is_file() or not is_scannable_text(path):
            continue
        if rel(root, path) == "scripts/check_skill_harness.py":
            if not extra_patterns:
                continue
            scan_patterns = extra_patterns
        else:
            scan_patterns = patterns
        text = path.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        for pat, desc in scan_patterns:
            for m in pat.finditer(text):
                line_no = text.count("\n", 0, m.start()) + 1
                rep.error(
                    "S1",
                    f"{rel(root, path)}:{line_no}",
                    f"{desc}（命中 `{m.group(0)}`）",
                    "替换为通用可分发示例或抽象表述，不写入个人路径、私网 IP、密钥或特定项目信息。",
                )


def check_s2_metadata_and_links(root: Path, rep: Report) -> None:
    skill_md = root / "SKILL.md"
    if not skill_md.exists():
        rep.error("S2", "SKILL.md", "缺少主入口文件 SKILL.md", "在 skill 根目录创建 SKILL.md。")
        return

    text = skill_md.read_text(encoding="utf-8").replace("\r\n", "\n")
    fm_match = re.match(r"^---\n(.*?)\n---\n", text, flags=re.DOTALL)
    if not fm_match:
        rep.error("S2", "SKILL.md:1", "缺少标准 YAML frontmatter", "在 SKILL.md 顶部补充 `---` 包裹的 name 与 description。")
    else:
        fm = fm_match.group(1)
        if not re.search(r"^name:\s*harness-engineering\s*$", fm, flags=re.MULTILINE):
            rep.error("S2", "SKILL.md:1", "frontmatter 缺少 `name: harness-engineering`", "设置正确的 skill 名称。")
        desc_m = re.search(r"^description:\s*(.+)$", fm, flags=re.MULTILINE)
        if not desc_m or not desc_m.group(1).strip().strip('"').strip("'"):
            rep.error("S2", "SKILL.md:1", "frontmatter 的 `description` 为空或缺失", "补充非空 description。")

    package_path = root / "assets/feature-map-template/package.json"
    try:
        package = json.loads(package_path.read_text(encoding="utf-8"))
        version = re.search(r'^  version: "([0-9]+[.][0-9]+[.][0-9]+)"$', fm_match.group(1) if fm_match else "", re.M)
        if not version or package["skillVersion"] != version.group(1) or not package["version"]:
            raise ValueError("version mismatch")
    except (OSError, ValueError, KeyError, TypeError):
        rep.error("S2", "package.json", "工作台缺少版本或与 Skill 版本不符", "核对 SKILL.md metadata.version 与 package.json skillVersion 及 version。")

    openai_yaml = root / "agents" / "openai.yaml"
    if not openai_yaml.exists():
        rep.error("S2", "agents/openai.yaml", "缺少 agents/openai.yaml", "补充界面展示元数据。")
    else:
        ytext = openai_yaml.read_text(encoding="utf-8").replace("\r\n", "\n")
        for key in ("display_name", "short_description", "default_prompt"):
            km = re.search(rf"^\s*{key}:\s*(.+)$", ytext, flags=re.MULTILINE)
            if not km or not km.group(1).strip().strip('"').strip("'"):
                rep.error("S2", "agents/openai.yaml", f"字段 `{key}` 缺失或为空", f"在 agents/openai.yaml 为 `{key}` 填写非空值。")

    md_link_re = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
    resolved_root = root.resolve()
    for md_path in sorted(root.rglob("*.md")):
        if any(part in FORBIDDEN_ARTIFACT_DIRS for part in md_path.parts):
            continue
        raw_content = md_path.read_text(encoding="utf-8").replace("\r\n", "\n")
        scrubbed = FENCED_CODE_RE.sub(lambda m: "\n" * m.group(0).count("\n"), raw_content)
        for m in md_link_re.finditer(scrubbed):
            target = m.group(1).strip()
            if target.startswith(("http://", "https://", "mailto:", "#")):
                continue
            target_clean = target.split("#", 1)[0]
            if not target_clean:
                continue
            resolved = (md_path.parent / target_clean).resolve()
            line_no = scrubbed.count("\n", 0, m.start()) + 1
            if not resolved.is_relative_to(resolved_root):
                rep.error(
                    "S2",
                    f"{rel(root, md_path)}:{line_no}",
                    f"Markdown 相对链接越出 skill 根目录：`{target}`",
                    "仅引用 skill 目录内部的相对路径，避免分发后失效。",
                )
            elif not resolved.exists():
                rep.error(
                    "S2",
                    f"{rel(root, md_path)}:{line_no}",
                    f"Markdown 相对链接目标不存在：`{target}`",
                    "修正链接路径或补齐目标文件。",
                )


def check_s3_pyramid_and_consistency(root: Path, rep: Report) -> None:
    skill_md = root / "SKILL.md"
    if not skill_md.exists():
        return
    skill_text = skill_md.read_text(encoding="utf-8")

    for token in REQUIRED_PYRAMID_TEXT_TOKENS:
        if token not in skill_text:
            rep.error(
                "S3",
                "SKILL.md",
                f"文本倒金字塔缺少关键标识 `{token}`",
                "按标准倒金字塔完整保留五层名称、cost 箭头与 @poteto 标注。",
            )

    for badge in REQUIRED_COLOR_BADGES:
        if badge not in skill_text:
            rep.error(
                "S3",
                "SKILL.md",
                f"缺少颜色分档标记 `{badge}`",
                "在规范输出结构中完整列出 6 档颜色标签。",
            )

    if "100%" not in skill_text or "0%" not in skill_text:
        rep.error(
            "S3",
            "SKILL.md",
            "缺少 0%–100% Harness 信任度百分比锚点定义",
            "明确写清 100% 与 0% 的业务含义。",
        )

    docs_to_scan = [
        skill_md,
        root / "HARNESS.md",
        root / "assets" / "feature-map-template" / "README.md",
        *(sorted((root / "references").glob("*.md")) if (root / "references").exists() else []),
    ]
    for doc_path in docs_to_scan:
        if not doc_path.exists():
            continue
        content = doc_path.read_text(encoding="utf-8").replace("\r\n", "\n")
        for pat, reason in LEGACY_CONTRADICTION_PATTERNS:
            for m in pat.finditer(content):
                line_no = content.count("\n", 0, m.start()) + 1
                rep.error(
                    "S3",
                    f"{rel(root, doc_path)}:{line_no}",
                    f"发现历史规则自相矛盾：{reason}",
                    "统一为限定委托范围的 0%–100% 信任度与扣分封顶口径。",
                )


def extract_custom_registry_keys(custom_text: str) -> set[str]:
    m = re.search(r"CUSTOM_ANIMATION_REGISTRY\b[^=]*=\s*\{(.*?)\};", custom_text, flags=re.DOTALL)
    if not m:
        return set()
    body = m.group(1)
    return set(re.findall(r"""['"]([A-Za-z0-9_-]+)['"]\s*:""", body))


def check_s4_template_integrity(root: Path, rep: Report) -> None:
    # Check schemas and helper scripts
    required_skill_assets = [
        "assets/schemas/feature-map.schema.json",
        "assets/schemas/harness-audit.schema.json",
        "assets/schemas/architecture.schema.json",
        "assets/schemas/decisions.schema.json",
        "assets/schemas/design-assets.schema.json",
        "scripts/validate_workbench_data.py",
        "scripts/build_workbench.py",
    ]
    for rf in required_skill_assets:
        p = root / rf
        if not p.exists():
            rep.error("S4", rf, f"缺少必需 schema 或脚本 `{rf}`", "补齐校验、构建脚本与 JSON Schema。")
        elif p.suffix == ".json":
            try:
                json.loads(p.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                rep.error("S4", rf, f"Schema JSON 非法：{exc}", "修复 JSON 语法。")

    tpl = root / "assets" / "feature-map-template"
    if not tpl.exists():
        rep.error("S4", "assets/feature-map-template", "缺少通用 React 模板目录", "补齐标准 React 前端模板。")
        return

    required_files = [
        "package.json",
        "tsconfig.json",
        "tsconfig.app.json",
        "tsconfig.node.json",
        "vite.config.ts",
        "index.html",
        "README.md",
        ".gitignore",
        "src/main.tsx",
        "src/App.tsx",
        "src/vite-env.d.ts",
        "src/styles/index.css",
        "src/styles/original.css",
        "src/styles/revision.css",
        "src/types/feature-map.ts",
        "src/utils/layout.ts",
        "src/utils/archLayout.ts",
        "src/utils/copyText.ts",
        "src/utils/storage.ts",
        "src/utils/dataLoader.ts",
        "src/data/feature-map.json",
        "src/data/harness-audit.json",
        "src/data/architecture.json",
        "src/data/decisions.json",
        "src/data/design-assets.json",
        "src/extensions/README.md",
        "src/components/PrecisionCanvas.tsx",
        "src/components/FeatureNode.tsx",
        "src/components/DetailDrawer.tsx",
        "src/components/Contract.tsx",
        "src/components/Playback.tsx",
        "src/components/DrawerResizeHandle.tsx",
        "src/components/AuditDashboard.tsx",
        "src/components/ArchitectureWorkbench.tsx",
        "src/components/DecisionsWorkbench.tsx",
        "src/components/animations/index.tsx",
        "src/components/animations/StateFramesAnim.tsx",
        "src/components/animations/FlowSwitchAnim.tsx",
        "src/components/animations/SlotRingAnim.tsx",
        "src/components/animations/CustomAnimations.tsx",
        "src/components/animations/GenericBehaviorFallback.tsx",
    ]
    for rf in required_files:
        if not (tpl / rf).exists():
            rep.error("S4", f"assets/feature-map-template/{rf}", f"缺少模板必需文件 `{rf}`", "按标准 React 模板规格补齐文件。")

    pkg_path = tpl / "package.json"
    app_tsconfig_path = tpl / "tsconfig.app.json"
    if pkg_path.exists():
        try:
            pkg = json.loads(pkg_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            rep.error("S4", rel(root, pkg_path), f"package.json 非法 JSON：{exc}", "修复 JSON 语法。")
            return
        scripts = pkg.get("scripts", {})
        for name in ("dev", "typecheck", "build", "preview"):
            if name not in scripts:
                rep.error("S4", rel(root, pkg_path), f"缺少标准脚本 `{name}`", f"在 package.json scripts 中添加 `{name}`。")
        if ("tsc -b" in scripts.get("typecheck", "") or "tsc -b" in scripts.get("build", "")) and app_tsconfig_path.exists():
            try:
                app_cfg = json.loads(app_tsconfig_path.read_text(encoding="utf-8"))
                opts = app_cfg.get("compilerOptions", {})
                if opts.get("noEmit") and not opts.get("composite"):
                    rep.error(
                        "S4",
                        rel(root, pkg_path),
                        "`tsc -b` 与 `noEmit: true` 且未设 `composite` 冲突，会导致 TS6306 构建失败",
                        "改为 `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit`。",
                    )
            except json.JSONDecodeError as exc:
                rep.error("S4", rel(root, app_tsconfig_path), f"tsconfig.app.json 非法 JSON：{exc}", "修复 JSON 语法。")

    # Run data validator across template src/data
    data_dir = tpl / "src" / "data"
    if data_dir.is_dir():
        val = validate_data_dir(data_dir, require_full_feature_arch_coverage=True)
        for iss in val.issues:
            if iss.severity == "error":
                rep.error("S4", f"assets/feature-map-template/src/data/{iss.location}", f"[{iss.code}] {iss.message}", "修正模板数据以通过数据契约校验。")

    # Verify custom animations referenced in template example exist in CUSTOM_ANIMATION_REGISTRY
    fmap_path = data_dir / "feature-map.json"
    custom_path = tpl / "src" / "components" / "animations" / "CustomAnimations.tsx"
    if fmap_path.exists() and custom_path.exists():
        try:
            fmap = json.loads(fmap_path.read_text(encoding="utf-8"))
            custom_keys = extract_custom_registry_keys(custom_path.read_text(encoding="utf-8"))
            for feat in fmap.get("features", []):
                vis = feat.get("visual", {})
                if isinstance(vis, dict) and vis.get("kind") == "custom":
                    cname = vis.get("name", "")
                    if cname not in custom_keys:
                        rep.error(
                            "S4",
                            rel(root, fmap_path),
                            f"模板示例节点 `{feat.get('id')}` 引用了未在 CUSTOM_ANIMATION_REGISTRY 注册的动画 `{cname}`",
                            "在 CustomAnimations.tsx 的 CUSTOM_ANIMATION_REGISTRY 对象中注册该键。",
                        )
        except json.JSONDecodeError:
            pass


def run_all_checks(root: Path, extra_patterns: list[tuple[re.Pattern[str], str]] | None = None) -> Report:
    rep = Report()
    check_s1_hygiene(root, rep, extra_patterns=extra_patterns)
    check_s2_metadata_and_links(root, rep)
    check_s3_pyramid_and_consistency(root, rep)
    check_s4_template_integrity(root, rep)
    return rep


def run_template_build_check(skill_root: Path, node_modules_dir: Path | None) -> bool:
    tpl = skill_root / "assets" / "feature-map-template"
    print("Running isolated React template typecheck & build...")
    with tempfile.TemporaryDirectory(prefix="skill-tpl-build-") as td:
        work = Path(td) / "template"
        shutil.copytree(tpl, work)
        if node_modules_dir is not None:
            resolved_nm = node_modules_dir.resolve()
            if not resolved_nm.is_dir():
                print(f"  [FAIL] --node-modules directory does not exist: {resolved_nm}")
                return False
            (work / "node_modules").symlink_to(resolved_nm)
        else:
            res = subprocess.run(["npm", "install"], cwd=work, capture_output=True, text=True)
            if res.returncode != 0:
                print("  [FAIL] npm install failed:\n" + res.stdout + res.stderr)
                return False

        build = subprocess.run(["npm", "run", "build"], cwd=work, capture_output=True, text=True)
        if build.returncode != 0:
            print("  [FAIL] npm run build failed:\n" + build.stdout + build.stderr)
            return False

        out_html = work / "dist" / "index.html"
        if not out_html.exists() or out_html.stat().st_size == 0:
            print("  [FAIL] dist/index.html missing or empty")
            return False
        print(f"  [PASS] template typecheck + build succeeded ({out_html.stat().st_size} bytes)")
        return True


def run_self_test(skill_root: Path) -> bool:
    """S5: Prove S1-S4 catch deliberate faults without unexpected false positives."""
    print("Running S5 counterexample self-tests...")
    base_rep = run_all_checks(skill_root)
    if not base_rep.ok:
        print("  [FAIL] Baseline skill has errors before fault injection:")
        for f in base_rep.findings:
            print(f"    [{f.rule}] {f.location}: {f.message}")
        return False

    def mutate_s1_windows_path(tmp: Path) -> None:
        p = tmp / "references" / "source-notes.md"
        p.write_text(p.read_text(encoding="utf-8") + "\nSee C:\\Users\\alice\\notes.txt\n", encoding="utf-8")

    def mutate_s1_private_ip(tmp: Path) -> None:
        p = tmp / "references" / "source-notes.md"
        p.write_text(p.read_text(encoding="utf-8") + "\nServer at 192.168.1.42:8080\n", encoding="utf-8")

    def mutate_version(tmp: Path) -> None:
        path = tmp / "assets/feature-map-template/package.json"
        doc = json.loads(path.read_text(encoding="utf-8"))
        doc["skillVersion"] = "mismatch"
        path.write_text(json.dumps(doc), encoding="utf-8")

    def mutate_s2_broken_link(tmp: Path) -> None:
        p = tmp / "SKILL.md"
        p.write_text(p.read_text(encoding="utf-8") + "\n[broken](references/does-not-exist.md)\n", encoding="utf-8")

    def mutate_s2_escape_link(tmp: Path) -> None:
        p = tmp / "SKILL.md"
        p.write_text(p.read_text(encoding="utf-8") + "\n[escape](../../../../etc/hosts)\n", encoding="utf-8")

    def mutate_s3_contradiction(tmp: Path) -> None:
        p = tmp / "references" / "trust-review.md"
        p.write_text(p.read_text(encoding="utf-8") + "\n按主张标注，不对项目打总分。\n", encoding="utf-8")

    def mutate_s4_missing_layout(tmp: Path) -> None:
        (tmp / "assets" / "feature-map-template" / "src" / "utils" / "layout.ts").unlink()

    def mutate_s4_bad_tier_enum(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "harness-audit.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["scopes"][0]["layers"][0]["tier"] = "purple"
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_bool_percent(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "harness-audit.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["scopes"][0]["trustPercent"] = True
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_bad_feature_ref(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "harness-audit.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["scopes"][0]["deductions"][0]["featureId"] = "nonexistent-node"
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_missing_layer(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "harness-audit.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["scopes"][0]["layers"].pop()
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_unregistered_custom_comment_bypass(tmp: Path) -> None:
        c = tmp / "assets" / "feature-map-template" / "src" / "components" / "animations" / "CustomAnimations.tsx"
        c.write_text("// 'fake-anim' mentioned only in comment\n" + c.read_text(encoding="utf-8"), encoding="utf-8")
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "feature-map.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["features"][1]["visual"] = {"kind": "custom", "name": "fake-anim"}
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_dangling_arch_subview(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "architecture.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["views"][0]["nodes"][0]["subViewId"] = "missing-subview"
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_duplicate_arch_node_id(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "architecture.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        dup = dict(data["views"][0]["nodes"][0])
        data["views"][0]["nodes"].append(dup)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_improper_decision_promotion(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "decisions.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["decisions"][1]["epistemicStatus"] = "confirmed"  # origin is agent-inferred
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_stale_evidence_unmarked(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "design-assets.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["evidence"][0]["snapshot"] = "old-deadbeef"
        data["evidence"][0]["freshness"] = "current"
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def mutate_s4_static_evidence_promoted_verified(tmp: Path) -> None:
        p = tmp / "assets" / "feature-map-template" / "src" / "data" / "design-assets.json"
        data = json.loads(p.read_text(encoding="utf-8"))
        data["claims"][0]["state"] = "verified"
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    cases: list[tuple[str, str, Callable[[Path], None]]] = [
        ("S1", "Windows single-backslash user path", mutate_s1_windows_path),
        ("S1", "RFC1918 private IP leak", mutate_s1_private_ip),
        ("S2", "stale workbench skill version", mutate_version),
        ("S2", "broken Markdown relative link", mutate_s2_broken_link),
        ("S2", "root-escaping relative link", mutate_s2_escape_link),
        ("S3", "legacy scoring contradiction", mutate_s3_contradiction),
        ("S4", "missing template src/utils/layout.ts", mutate_s4_missing_layout),
        ("S4", "invalid layer tier enum", mutate_s4_bad_tier_enum),
        ("S4", "boolean trustPercent bypass", mutate_s4_bool_percent),
        ("S4", "broken deduction featureId", mutate_s4_bad_feature_ref),
        ("S4", "missing pyramid layer", mutate_s4_missing_layer),
        ("S4", "unregistered custom animation (comment bypass)", mutate_s4_unregistered_custom_comment_bypass),
        ("S4", "dangling architecture subViewId", mutate_s4_dangling_arch_subview),
        ("S4", "duplicate architecture node id", mutate_s4_duplicate_arch_node_id),
        ("S4", "improper agent-inferred -> confirmed promotion", mutate_s4_improper_decision_promotion),
        ("S4", "unmarked stale evidence snapshot mismatch", mutate_s4_stale_evidence_unmarked),
        ("S4", "static unexecuted evidence promoted to verified claim", mutate_s4_static_evidence_promoted_verified),
    ]

    all_passed = True
    for expected_rule, desc, mutator in cases:
        with tempfile.TemporaryDirectory(prefix="skill-harness-test-") as td:
            copy_dir = Path(td) / "skill"
            shutil.copytree(skill_root, copy_dir)
            mutator(copy_dir)
            rep = run_all_checks(copy_dir)
            rules_hit = {f.rule for f in rep.findings}
            if rules_hit == {expected_rule}:
                print(f"  [PASS] {expected_rule} caught: {desc}")
            else:
                print(f"  [FAIL] expected {{{expected_rule}}} for `{desc}`, got {sorted(rules_hit)}")
                all_passed = False

    return all_passed


def load_extra_deny_patterns(patterns: list[str], deny_file: Path | None) -> list[tuple[re.Pattern[str], str]]:
    raw: list[str] = list(patterns)
    if deny_file is not None:
        if not deny_file.is_file():
            raise FileNotFoundError(f"--deny-file does not exist: {deny_file}")
        for line in deny_file.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if s and not s.startswith("#"):
                raw.append(s)
    return [(re.compile(p, re.IGNORECASE), "命中外部传入的禁止分发模式") for p in raw]


def main() -> int:
    parser = argparse.ArgumentParser(description="Harness gate for the harness-engineering skill.")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Path to the skill root directory.",
    )
    parser.add_argument(
        "--deny-pattern",
        action="append",
        default=[],
        help="Optional regex pattern forbidden in distributable files (repeatable).",
    )
    parser.add_argument(
        "--deny-file",
        type=Path,
        default=None,
        help="Optional file containing one forbidden regex per line.",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run S5 counterexample self-tests proving S1-S4 catch deliberate faults.",
    )
    parser.add_argument(
        "--check-template-build",
        action="store_true",
        help="Copy React template to a temp dir and run strict typecheck + production build.",
    )
    parser.add_argument(
        "--node-modules",
        type=Path,
        default=None,
        help="Optional existing node_modules directory to symlink during --check-template-build (offline reuse).",
    )
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        extra = load_extra_deny_patterns(args.deny_pattern, args.deny_file)
    except FileNotFoundError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    rep = run_all_checks(root, extra_patterns=extra)
    if rep.ok:
        print(f"PASS: skill harness checks S1-S4 clean ({root.name})")
    else:
        print(f"FAIL: {len(rep.findings)} issue(s) found in {root.name}:")
        for f in rep.findings:
            print(f"  [{f.rule}] {f.location}: {f.message}\n    -> {f.fix}")
        return 1

    if args.self_test:
        if not run_self_test(root):
            return 1
        print("PASS: S5 counterexample self-tests passed.")

    if args.check_template_build:
        if not run_template_build_check(root, args.node_modules):
            return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Validate Feature Map Architecture Workbench JSON data files.

Supports both full v2 workbenches (feature-map, harness-audit, architecture, decisions,
design-assets) and legacy v1/partial data directories (e.g. feature-map + harness-audit only).

Checks:
  V1  Schema, required fields, strict enums, boolean-safe numbers, 5-layer Poteto pyramid.
  V2  Duplicate ID detection across all entities.
  V3  Dangling reference detection across features, edges, audit deductions, architecture views/nodes/
      edges/participants/steps/drilldowns, decisions, claims, assumptions, traces, evidence, recovery.
  V4  Stale evidence detection (snapshot mismatch vs source.revision without explicit stale/unknown
      marking, and verified claims backed by stale evidence).
  V5  Improper epistemic / evidence promotion detection (inferred/unknown promoted to confirmed,
      missing sourceRefs on extracted_fact/confirmed, static/unexecuted evidence promoted to runtime
      passed or verified claim).
  V6  Optional full feature-to-architecture linkage check (--require-full-feature-arch-coverage).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

REQUIRED_PYRAMID_LAYERS = [
    "codebase",
    "static-analysis",
    "verification",
    "prose",
    "human-review",
]
VALID_STATUSES = {"shipped", "evolving", "planned"}
VALID_TIERS = {"green", "blue", "yellow", "orange", "red", "white"}
VALID_LAYERS = {"pure", "glue", "driver", "ui"}
VALID_EDGE_KINDS = {"evolve", "feed"}
VALID_VISUAL_KINDS = {"state-frames", "flow-switch", "slot-ring", "custom"}
VALID_FRAME_STYLES = {"browser", "phone", "watch", "plain"}
VALID_EPISTEMIC = {"extracted_fact", "inferred", "confirmed", "unknown"}
VALID_FRESHNESS = {"current", "stale", "unknown"}
VALID_ARCH_LAYERS = {"system", "model", "dataflow", "sequence", "deployment", "subview"}
VALID_ARCH_EDGE_KINDS = {"data", "control", "state", "boundary", "guard", "conditional"}
VALID_DECISION_ORIGINS = {"source-code", "recorded-doc", "human-confirmed", "agent-inferred", "unknown"}
VALID_CLAIM_STATES = {"verified", "partial", "unknown", "reverify", "failed"}
VALID_ASSUMPTION_STATES = {"confirmed", "provisional", "unknown", "disproven"}
VALID_TRACE_KINDS = {"illustrative", "simulated", "measured"}

STATIC_ENV_RE = re.compile(r"(静态|非执行|未执行|static|source[- ]only|unexecuted)", re.IGNORECASE)
PASSED_RESULT_RE = re.compile(r"(?<!未)(?<!不)(通过|passed|verified)", re.IGNORECASE)
UNEXECUTED_RESULT_RE = re.compile(r"(未执行|未实测|未知|unexecuted|not run|unknown)", re.IGNORECASE)


@dataclass
class Issue:
    code: str
    severity: str  # "error" | "warning"
    location: str
    message: str


@dataclass
class ValidationResult:
    issues: list[Issue] = field(default_factory=list)

    def error(self, code: str, location: str, message: str) -> None:
        self.issues.append(Issue(code=code, severity="error", location=location, message=message))

    def warn(self, code: str, location: str, message: str) -> None:
        self.issues.append(Issue(code=code, severity="warning", location=location, message=message))

    @property
    def ok(self) -> bool:
        return all(i.severity != "error" for i in self.issues)


def is_number(val: object) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool)


def load_json_strict(path: Path, res: ValidationResult) -> dict[str, Any] | None:
    def no_dups(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        obj: dict[str, Any] = {}
        for k, v in pairs:
            if k in obj:
                raise ValueError(f"duplicate JSON key `{k}`")
            obj[k] = v
        return obj

    try:
        data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=no_dups)
    except (json.JSONDecodeError, ValueError) as exc:
        res.error("V1", path.name, f"非法 JSON 或重复键：{exc}")
        return None
    if not isinstance(data, dict):
        res.error("V1", path.name, "根节点必须为 JSON 对象")
        return None
    return data


def snapshot_matches(revision: str, snapshot: str) -> bool:
    rev = revision.strip()
    snap = snapshot.strip()
    if not rev or not snap:
        return False
    if rev == snap:
        return True
    if len(snap) >= 7 and rev.startswith(snap):
        return True
    if len(rev) >= 7 and snap.startswith(rev):
        return True
    return False


def validate_data_dir(
    data_dir: Path,
    *,
    require_full_feature_arch_coverage: bool = False,
) -> ValidationResult:
    res = ValidationResult()

    fmap_path = data_dir / "feature-map.json"
    audit_path = data_dir / "harness-audit.json"
    arch_path = data_dir / "architecture.json"
    dec_path = data_dir / "decisions.json"
    assets_path = data_dir / "design-assets.json"

    if not fmap_path.is_file():
        res.error("V1", "feature-map.json", "缺少必需文件 feature-map.json")
        return res

    fmap = load_json_strict(fmap_path, res)
    if fmap is None:
        return res

    feature_ids: set[str] = set()
    features = fmap.get("features", [])
    if not isinstance(features, list) or not features:
        res.error("V1", "feature-map.json", "features 必须为非空数组")
        features = []

    for feat in features:
        if not isinstance(feat, dict):
            res.error("V1", "feature-map.json", "features 元素必须为对象")
            continue
        fid = feat.get("id", "")
        if not isinstance(fid, str) or not fid:
            res.error("V1", "feature-map.json", "存在缺失 id 的功能节点")
            continue
        if fid in feature_ids:
            res.error("V2", f"feature-map.json#{fid}", f"功能节点 id 重复：`{fid}`")
        else:
            feature_ids.add(fid)

        if feat.get("status") not in VALID_STATUSES:
            res.error("V1", f"feature-map.json#{fid}", f"status=`{feat.get('status')}` 非法")
        harness = feat.get("harness", {})
        if not isinstance(harness, dict) or harness.get("tier") not in VALID_TIERS:
            res.error("V1", f"feature-map.json#{fid}", "harness.tier 非法")
        pos = feat.get("position", {})
        if not isinstance(pos, dict) or not is_number(pos.get("x")) or not is_number(pos.get("y")):
            res.error("V1", f"feature-map.json#{fid}", "position 必须包含数值 x/y")
        for ref in feat.get("codeRefs", []):
            if not isinstance(ref, dict) or ref.get("layer") not in VALID_LAYERS:
                res.error("V1", f"feature-map.json#{fid}", f"codeRefs.layer 非法：{ref}")
        vis = feat.get("visual", {})
        vkind = vis.get("kind") if isinstance(vis, dict) else None
        if vkind not in VALID_VISUAL_KINDS:
            res.error("V1", f"feature-map.json#{fid}", f"visual.kind=`{vkind}` 非法")
        elif vkind == "state-frames":
            if vis.get("frameStyle") not in VALID_FRAME_STYLES:
                res.error("V1", f"feature-map.json#{fid}", f"frameStyle=`{vis.get('frameStyle')}` 非法")
            if not isinstance(vis.get("steps"), list) or not vis.get("steps"):
                res.error("V1", f"feature-map.json#{fid}", "state-frames.steps 为空")
        elif vkind == "custom":
            if not isinstance(vis.get("name"), str) or not vis.get("name", "").strip():
                res.error("V1", f"feature-map.json#{fid}", "custom 动画缺少非空 name")

    edge_ids: set[str] = set()
    for edge in fmap.get("edges", []):
        eid = edge.get("id", "")
        if not isinstance(eid, str) or not eid:
            res.error("V1", "feature-map.json", "边缺少 id")
        elif eid in edge_ids:
            res.error("V2", f"feature-map.json#{eid}", f"边 id 重复：`{eid}`")
        else:
            edge_ids.add(eid)
        if edge.get("kind") not in VALID_EDGE_KINDS:
            res.error("V1", f"feature-map.json#{eid}", f"边 kind=`{edge.get('kind')}` 非法")
        for end in ("source", "target"):
            val = edge.get(end, "")
            if val not in feature_ids:
                res.error("V3", f"feature-map.json#{eid}", f"悬空引用：边 {end}=`{val}` 不存在于 features")

    # Audit validation (optional for minimal degradation, validated strictly when present)
    if audit_path.is_file():
        audit = load_json_strict(audit_path, res)
        if audit is not None:
            scopes = audit.get("scopes", [])
            if not isinstance(scopes, list) or not scopes:
                res.error("V1", "harness-audit.json", "scopes 必须为非空数组")
                scopes = []
            scope_ids: set[str] = set()
            for scope in scopes:
                sid = scope.get("id", "")
                if not isinstance(sid, str) or not sid:
                    res.error("V1", "harness-audit.json", "scope 缺少 id")
                elif sid in scope_ids:
                    res.error("V2", f"harness-audit.json#{sid}", f"scope id 重复：`{sid}`")
                else:
                    scope_ids.add(sid)

                pct = scope.get("trustPercent")
                if not is_number(pct) or not (0 <= pct <= 100):
                    res.error("V1", f"harness-audit.json#{sid}", f"trustPercent=`{pct}` 非法（须为 0–100 数值）")
                layers = scope.get("layers", [])
                layer_ids = [l.get("id") for l in layers if isinstance(l, dict)]
                if layer_ids != REQUIRED_PYRAMID_LAYERS:
                    res.error("V1", f"harness-audit.json#{sid}", f"五层顺序或集合不完整：{layer_ids}")
                for layer in layers:
                    lid = layer.get("id", "<unknown>")
                    if layer.get("tier") not in VALID_TIERS:
                        res.error("V1", f"harness-audit.json#{sid}.{lid}", f"tier=`{layer.get('tier')}` 非法")
                    for fn in ("shortOk", "shortGap", "shortAction", "action", "evidenceState"):
                        if not isinstance(layer.get(fn), str) or not layer.get(fn, "").strip():
                            res.error("V1", f"harness-audit.json#{sid}.{lid}", f"缺少非空字段 `{fn}`")
                    for lf in ("mechanisms", "blindSpots"):
                        if not isinstance(layer.get(lf), list):
                            res.error("V1", f"harness-audit.json#{sid}.{lid}", f"`{lf}` 必须为数组")
                next_imp = scope.get("nextImprovement", {})
                if not isinstance(next_imp, dict) or not isinstance(next_imp.get("triggers"), list):
                    res.error("V1", f"harness-audit.json#{sid}", "nextImprovement.triggers 必须为数组")
                ded_ids: set[str] = set()
                for ded in scope.get("deductions", []):
                    did = ded.get("id", "")
                    if did in ded_ids:
                        res.error("V2", f"harness-audit.json#{sid}.{did}", f"扣分项 id 重复：`{did}`")
                    else:
                        ded_ids.add(did)
                    ref_fid = ded.get("featureId")
                    if ref_fid and ref_fid not in feature_ids:
                        res.error("V3", f"harness-audit.json#{sid}.{did}", f"悬空引用：扣分项 featureId=`{ref_fid}` 不存在")

    # Pre-load decisions IDs for cross-checking architecture <-> decisions
    decisions_doc: dict[str, Any] | None = None
    decision_ids: set[str] = set()
    if dec_path.is_file():
        decisions_doc = load_json_strict(dec_path, res)
        if decisions_doc is not None:
            for d in decisions_doc.get("decisions", []):
                did = d.get("id", "")
                if isinstance(did, str) and did:
                    if did in decision_ids:
                        res.error("V2", f"decisions.json#{did}", f"决策 id 重复：`{did}`")
                    else:
                        decision_ids.add(did)

    # Architecture validation
    arch_doc: dict[str, Any] | None = None
    view_entity_ids: dict[str, set[str]] = {}
    covered_features: set[str] = set()
    if arch_path.is_file():
        arch_doc = load_json_strict(arch_path, res)
        if arch_doc is not None:
            if arch_doc.get("schemaVersion") != 2:
                res.error("V1", "architecture.json", "schemaVersion 必须为 2")
            views = arch_doc.get("views", [])
            if not isinstance(views, list) or not views:
                res.error("V1", "architecture.json", "views 必须为非空数组")
                views = []

            view_ids: set[str] = set()
            for v in views:
                vid = v.get("id", "")
                if not isinstance(vid, str) or not vid:
                    res.error("V1", "architecture.json", "存在缺少 id 的架构视图")
                    continue
                if vid in view_ids:
                    res.error("V2", f"architecture.json#{vid}", f"架构视图 id 重复：`{vid}`")
                else:
                    view_ids.add(vid)
                view_entity_ids[vid] = set()
                for n in v.get("nodes", []) or []:
                    if isinstance(n, dict) and isinstance(n.get("id"), str):
                        view_entity_ids[vid].add(n["id"])
                for p in v.get("participants", []) or []:
                    if isinstance(p, dict) and isinstance(p.get("id"), str):
                        view_entity_ids[vid].add(p["id"])
                for s in v.get("steps", []) or []:
                    if isinstance(s, dict) and isinstance(s.get("id"), str):
                        view_entity_ids[vid].add(s["id"])

            for v in views:
                vid = v.get("id", "<unknown>")
                if v.get("layer") not in VALID_ARCH_LAYERS:
                    res.error("V1", f"architecture.json#{vid}", f"layer=`{v.get('layer')}` 非法")
                ep = v.get("epistemicStatus")
                if ep not in VALID_EPISTEMIC:
                    res.error("V1", f"architecture.json#{vid}", f"epistemicStatus=`{ep}` 非法")
                if ep in ("extracted_fact", "confirmed") and not v.get("sourceRefs"):
                    res.error("V5", f"architecture.json#{vid}", f"不当提升：视图标为 `{ep}` 但缺少 sourceRefs")

                pvid = v.get("parentViewId")
                if pvid and pvid not in view_ids:
                    res.error("V3", f"architecture.json#{vid}", f"悬空引用：parentViewId=`{pvid}` 不存在")
                pnid = v.get("parentNodeId")
                if pnid and pvid and pvid in view_entity_ids and pnid not in view_entity_ids[pvid]:
                    res.error("V3", f"architecture.json#{vid}", f"悬空引用：parentNodeId=`{pnid}` 不在父视图 `{pvid}` 中")

                for fid in v.get("featureIds", []) or []:
                    if fid not in feature_ids:
                        res.error("V3", f"architecture.json#{vid}", f"悬空引用：视图 featureId=`{fid}` 不存在")
                    else:
                        covered_features.add(fid)

                vkind = v.get("kind")
                if vkind == "graph":
                    node_ids: set[str] = set()
                    for n in v.get("nodes", []) or []:
                        nid = n.get("id", "")
                        if not nid:
                            res.error("V1", f"architecture.json#{vid}", "图节点缺少 id")
                            continue
                        if nid in node_ids:
                            res.error("V2", f"architecture.json#{vid}.{nid}", f"组件节点 id 重复：`{nid}`")
                        else:
                            node_ids.add(nid)
                        nep = n.get("epistemicStatus")
                        if nep not in VALID_EPISTEMIC:
                            res.error("V1", f"architecture.json#{vid}.{nid}", f"epistemicStatus=`{nep}` 非法")
                        if nep in ("extracted_fact", "confirmed") and not n.get("sourceRefs"):
                            res.error("V5", f"architecture.json#{vid}.{nid}", f"不当提升：节点标为 `{nep}` 但缺少 sourceRefs")
                        if n.get("freshness") and n.get("freshness") not in VALID_FRESHNESS:
                            res.error("V1", f"architecture.json#{vid}.{nid}", f"freshness=`{n.get('freshness')}` 非法")
                        if not is_number(n.get("x")) or not is_number(n.get("y")):
                            res.error("V1", f"architecture.json#{vid}.{nid}", "节点坐标 x/y 必须为数值")
                        sub_id = n.get("subViewId")
                        if sub_id:
                            if sub_id == vid:
                                res.error("V3", f"architecture.json#{vid}.{nid}", f"子图自循环：subViewId=`{sub_id}` 指向当前视图")
                            elif sub_id not in view_ids:
                                res.error("V3", f"architecture.json#{vid}.{nid}", f"悬空引用：subViewId=`{sub_id}` 不存在")
                        for fid in n.get("featureIds", []) or []:
                            if fid not in feature_ids:
                                res.error("V3", f"architecture.json#{vid}.{nid}", f"悬空引用：featureId=`{fid}` 不存在")
                            else:
                                covered_features.add(fid)
                        if decisions_doc is not None:
                            for did in n.get("decisionIds", []) or []:
                                if did not in decision_ids:
                                    res.error("V3", f"architecture.json#{vid}.{nid}", f"悬空引用：decisionId=`{did}` 不存在")

                    aedge_ids: set[str] = set()
                    for e in v.get("edges", []) or []:
                        eid = e.get("id", "")
                        if eid in aedge_ids:
                            res.error("V2", f"architecture.json#{vid}.{eid}", f"架构边 id 重复：`{eid}`")
                        else:
                            aedge_ids.add(eid)
                        if e.get("kind") not in VALID_ARCH_EDGE_KINDS:
                            res.error("V1", f"architecture.json#{vid}.{eid}", f"架构边 kind=`{e.get('kind')}` 非法")
                        for end in ("source", "target"):
                            target_id = e.get(end, "")
                            if target_id not in node_ids:
                                res.error("V3", f"architecture.json#{vid}.{eid}", f"悬空引用：架构边 {end}=`{target_id}` 不存在")

                elif vkind == "sequence":
                    part_ids: set[str] = set()
                    for p in v.get("participants", []) or []:
                        pid = p.get("id", "")
                        if pid in part_ids:
                            res.error("V2", f"architecture.json#{vid}.{pid}", f"时序参与者 id 重复：`{pid}`")
                        else:
                            part_ids.add(pid)
                        pep = p.get("epistemicStatus")
                        if pep not in VALID_EPISTEMIC:
                            res.error("V1", f"architecture.json#{vid}.{pid}", f"epistemicStatus=`{pep}` 非法")
                        if pep in ("extracted_fact", "confirmed") and not p.get("sourceRefs"):
                            res.error("V5", f"architecture.json#{vid}.{pid}", f"不当提升：参与者标为 `{pep}` 但缺少 sourceRefs")
                        for fid in p.get("featureIds", []) or []:
                            if fid not in feature_ids:
                                res.error("V3", f"architecture.json#{vid}.{pid}", f"悬空引用：featureId=`{fid}` 不存在")
                            else:
                                covered_features.add(fid)

                    step_ids: set[str] = set()
                    for s in v.get("steps", []) or []:
                        sid = s.get("id", "")
                        if sid in step_ids:
                            res.error("V2", f"architecture.json#{vid}.{sid}", f"时序步骤 id 重复：`{sid}`")
                        else:
                            step_ids.add(sid)
                        for end in ("from", "to"):
                            if s.get(end) not in part_ids:
                                res.error("V3", f"architecture.json#{vid}.{sid}", f"悬空引用：时序步骤 {end}=`{s.get(end)}` 不存在")
                        sep = s.get("epistemicStatus")
                        if sep not in VALID_EPISTEMIC:
                            res.error("V1", f"architecture.json#{vid}.{sid}", f"epistemicStatus=`{sep}` 非法")
                        if sep in ("extracted_fact", "confirmed") and not s.get("sourceRefs"):
                            res.error("V5", f"architecture.json#{vid}.{sid}", f"不当提升：时序步骤标为 `{sep}` 但缺少 sourceRefs")
                        for fid in s.get("featureIds", []) or []:
                            if fid not in feature_ids:
                                res.error("V3", f"architecture.json#{vid}.{sid}", f"悬空引用：featureId=`{fid}` 不存在")
                            else:
                                covered_features.add(fid)
                        if decisions_doc is not None:
                            for did in s.get("decisionIds", []) or []:
                                if did not in decision_ids:
                                    res.error("V3", f"architecture.json#{vid}.{sid}", f"悬空引用：decisionId=`{did}` 不存在")
                else:
                    res.error("V1", f"architecture.json#{vid}", f"视图 kind=`{vkind}` 非法（须为 graph 或 sequence）")

            if require_full_feature_arch_coverage:
                uncovered = sorted(feature_ids - covered_features)
                if uncovered:
                    res.error("V6", "architecture.json", f"以下功能未在架构视图中建立关联：{uncovered}")

    # Decisions validation
    if decisions_doc is not None:
        if decisions_doc.get("schemaVersion") != 2:
            res.error("V1", "decisions.json", "schemaVersion 必须为 2")
        cur_rev = str((decisions_doc.get("source") or {}).get("revision", "")).strip()
        for d in decisions_doc.get("decisions", []) or []:
            did = d.get("id", "<unknown>")
            ep = d.get("epistemicStatus")
            origin = d.get("origin")
            freshness = d.get("freshness", "current")
            refs = d.get("sourceRefs", []) or []
            snap = str(d.get("snapshot", "")).strip()

            if ep not in VALID_EPISTEMIC:
                res.error("V1", f"decisions.json#{did}", f"epistemicStatus=`{ep}` 非法")
            if origin not in VALID_DECISION_ORIGINS:
                res.error("V1", f"decisions.json#{did}", f"origin=`{origin}` 非法")
            if freshness not in VALID_FRESHNESS:
                res.error("V1", f"decisions.json#{did}", f"freshness=`{freshness}` 非法")

            # V5 Improper promotion checks
            if ep == "confirmed" and origin in ("agent-inferred", "unknown"):
                res.error("V5", f"decisions.json#{did}", f"不当提升：origin=`{origin}` 的决策不得标为 `confirmed`")
            if ep in ("confirmed", "extracted_fact") and not refs:
                res.error("V5", f"decisions.json#{did}", f"不当提升：标为 `{ep}` 的决策缺少 sourceRefs")
            if ep == "confirmed" and freshness == "stale":
                res.error("V5", f"decisions.json#{did}", "不当提升：过期（stale）决策不得标为 `confirmed`")

            # V4 Stale evidence check
            if cur_rev and snap and not snapshot_matches(cur_rev, snap) and freshness == "current":
                res.error(
                    "V4",
                    f"decisions.json#{did}",
                    f"过期证据未标记：snapshot=`{snap}` 与当前基线 `{cur_rev}` 不一致，须更新复核或标为 `stale`/`unknown`",
                )

            # V3 Dangling refs
            for fid in d.get("featureIds", []) or []:
                if fid not in feature_ids:
                    res.error("V3", f"decisions.json#{did}", f"悬空引用：featureId=`{fid}` 不存在")
            if arch_doc is not None:
                for ar in d.get("archRefs", []) or []:
                    avid = ar.get("viewId", "")
                    if avid not in view_entity_ids:
                        res.error("V3", f"decisions.json#{did}", f"悬空引用：archRef viewId=`{avid}` 不存在")
                    elif ar.get("nodeId") and ar["nodeId"] not in view_entity_ids[avid]:
                        res.error("V3", f"decisions.json#{did}", f"悬空引用：archRef nodeId=`{ar['nodeId']}` 不在视图 `{avid}` 中")

    # Design assets validation
    if assets_path.is_file():
        assets = load_json_strict(assets_path, res)
        if assets is not None:
            if assets.get("schemaVersion") != 2:
                res.error("V1", "design-assets.json", "schemaVersion 必须为 2")
            cur_rev = str((assets.get("source") or {}).get("revision", "")).strip()

            assumption_map: dict[str, dict[str, Any]] = {}
            for a in assets.get("assumptions", []) or []:
                aid = a.get("id", "")
                if not aid:
                    res.error("V1", "design-assets.json", "assumption 缺少 id")
                    continue
                if aid in assumption_map:
                    res.error("V2", f"design-assets.json#{aid}", f"assumption id 重复：`{aid}`")
                else:
                    assumption_map[aid] = a
                if a.get("state") not in VALID_ASSUMPTION_STATES:
                    res.error("V1", f"design-assets.json#{aid}", f"assumption state=`{a.get('state')}` 非法")

            claim_map: dict[str, dict[str, Any]] = {}
            for c in assets.get("claims", []) or []:
                cid = c.get("id", "")
                if not cid:
                    res.error("V1", "design-assets.json", "claim 缺少 id")
                    continue
                if cid in claim_map:
                    res.error("V2", f"design-assets.json#{cid}", f"claim id 重复：`{cid}`")
                else:
                    claim_map[cid] = c
                if c.get("featureId") not in feature_ids:
                    res.error("V3", f"design-assets.json#{cid}", f"悬空引用：claim featureId=`{c.get('featureId')}` 不存在")
                if c.get("state") and c.get("state") not in VALID_CLAIM_STATES:
                    res.error("V1", f"design-assets.json#{cid}", f"claim state=`{c.get('state')}` 非法")
                for aid in c.get("assumptionIds", []) or []:
                    if aid not in assumption_map:
                        res.error("V3", f"design-assets.json#{cid}", f"悬空引用：assumptionId=`{aid}` 不存在")

            trace_ids: set[str] = set()
            traces_by_claim: dict[str, list[dict[str, Any]]] = {}
            for t in assets.get("traces", []) or []:
                tid = t.get("id", "")
                if tid in trace_ids:
                    res.error("V2", f"design-assets.json#{tid}", f"trace id 重复：`{tid}`")
                else:
                    trace_ids.add(tid)
                if t.get("kind") not in VALID_TRACE_KINDS:
                    res.error("V1", f"design-assets.json#{tid}", f"trace kind=`{t.get('kind')}` 非法")
                cid = t.get("claimId", "")
                if cid not in claim_map:
                    res.error("V3", f"design-assets.json#{tid}", f"悬空引用：trace claimId=`{cid}` 不存在")
                else:
                    traces_by_claim.setdefault(cid, []).append(t)

            ev_ids: set[str] = set()
            ev_by_claim: dict[str, list[dict[str, Any]]] = {}
            for e in assets.get("evidence", []) or []:
                eid = e.get("id", "")
                if eid in ev_ids:
                    res.error("V2", f"design-assets.json#{eid}", f"evidence id 重复：`{eid}`")
                else:
                    ev_ids.add(eid)
                cid = e.get("claimId", "")
                if cid not in claim_map:
                    res.error("V3", f"design-assets.json#{eid}", f"悬空引用：evidence claimId=`{cid}` 不存在")
                else:
                    ev_by_claim.setdefault(cid, []).append(e)
                for aid in e.get("assumptionIds", []) or []:
                    if aid not in assumption_map:
                        res.error("V3", f"design-assets.json#{eid}", f"悬空引用：evidence assumptionId=`{aid}` 不存在")

                env = str(e.get("environment", ""))
                result_txt = str(e.get("result", ""))
                freshness = e.get("freshness", "current")
                snap = str(e.get("snapshot", "")).strip()
                if freshness not in VALID_FRESHNESS:
                    res.error("V1", f"design-assets.json#{eid}", f"evidence freshness=`{freshness}` 非法")

                # V5: Static / unexecuted source cannot claim runtime passed
                if STATIC_ENV_RE.search(env) and PASSED_RESULT_RE.search(result_txt) and not UNEXECUTED_RESULT_RE.search(result_txt):
                    res.error("V5", f"design-assets.json#{eid}", f"不当提升：静态/非执行环境 `{env}` 不得宣称运行通过 `{result_txt}`")

                # V4: Stale snapshot mismatch (allow explicit local/historical markers when freshness is unknown/stale)
                if (
                    cur_rev
                    and snap
                    and not snapshot_matches(cur_rev, snap)
                    and not snap.startswith("本地")
                    and freshness == "current"
                ):
                    res.error(
                        "V4",
                        f"design-assets.json#{eid}",
                        f"过期证据未标记：evidence snapshot=`{snap}` 与当前基线 `{cur_rev}` 不一致，须标为 `stale`/`unknown`",
                    )

            for r in assets.get("recovery", []) or []:
                if r.get("claimId") not in claim_map:
                    res.error("V3", "design-assets.json#recovery", f"悬空引用：recovery claimId=`{r.get('claimId')}` 不存在")

            # V4/V5 claim-level promotion check
            for cid, c in claim_map.items():
                if c.get("state") == "verified":
                    evs = ev_by_claim.get(cid, [])
                    trs = traces_by_claim.get(cid, [])
                    if not evs:
                        res.error("V5", f"design-assets.json#{cid}", "不当提升：claim 标为 `verified` 但缺少直接证据")
                    if any(e.get("freshness") == "stale" for e in evs):
                        res.error("V4", f"design-assets.json#{cid}", "过期证据阻断：存在 stale 证据时 claim 不得标为 `verified`")
                    if evs and all(
                        STATIC_ENV_RE.search(str(e.get("environment", "")))
                        or UNEXECUTED_RESULT_RE.search(str(e.get("result", "")))
                        for e in evs
                    ):
                        res.error("V5", f"design-assets.json#{cid}", "不当提升：仅含静态/未执行证据时 claim 不得标为 `verified`")
                    if trs and all(t.get("kind") == "illustrative" for t in trs) and not any(
                        not STATIC_ENV_RE.search(str(e.get("environment", ""))) for e in evs
                    ):
                        res.error("V5", f"design-assets.json#{cid}", "不当提升：仅有示意轨迹（illustrative）时不得标为 `verified`")
                    for aid in c.get("assumptionIds", []) or []:
                        ast = (assumption_map.get(aid) or {}).get("state")
                        if ast in ("unknown", "disproven"):
                            res.error("V5", f"design-assets.json#{cid}", f"不当提升：依赖假设 `{aid}` 状态为 `{ast}`，claim 不得标为 `verified`")

    return res


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Feature Map Architecture Workbench data.")
    parser.add_argument("data_dir", type=Path, help="Directory containing feature-map.json and optional workbench JSON files.")
    parser.add_argument(
        "--require-full-feature-arch-coverage",
        action="store_true",
        help="Require every feature in feature-map.json to be linked in architecture.json when present.",
    )
    args = parser.parse_args()
    result = validate_data_dir(
        args.data_dir.resolve(),
        require_full_feature_arch_coverage=args.require_full_feature_arch_coverage,
    )
    if result.ok:
        print(f"PASS: workbench data valid ({args.data_dir})")
        return 0
    print(f"FAIL: {len(result.issues)} issue(s) found in {args.data_dir}:")
    for iss in result.issues:
        print(f"  [{iss.code}] {iss.location}: {iss.message}")
    return 1


if __name__ == "__main__":
    sys.exit(main())

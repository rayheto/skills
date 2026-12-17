import { useState } from 'react';
import { copyText } from '../utils/copyText';
import type { FeatureEdge, FeatureItem, FeatureStatus } from '../types/feature-map';

const LAYER_LABELS = {
  pure: '纯逻辑核心',
  glue: '外部联动层',
  driver: '底层适配驱动',
  ui: '界面交互层',
} as const;

export const STATUS_LABELS: Record<FeatureStatus, string> = {
  shipped: '已落地',
  evolving: '演化中',
  planned: '规划演化',
};

interface Props {
  f: FeatureItem;
  all: FeatureItem[];
  edges: FeatureEdge[];
  go: (id: string) => void;
  revision?: string;
}

export function Contract({ f, all, edges, go, revision }: Props) {
  const [copy, setCopy] = useState('复制示例需求');
  const cur = f.currentBehavior;
  const revLabel = cur?.revision ?? revision;

  return (
    <section className="contract">
      {cur && (
        <>
          <h3>当前行为{revLabel ? ` · ${revLabel} 静态核对` : ' · 静态核对'}</h3>
          <p>
            <b>触发</b>　{cur.trigger}
          </p>
          <p>
            <b>结果</b>　{cur.outcome}
          </p>
          <p>
            <b>兜底</b>　{cur.fallback}
          </p>
          {cur.refs.length > 0 && <code>{cur.refs.join(' · ')}</code>}
          {cur.checkSuggestion && (
            <p>
              <b>验证建议</b>　{cur.checkSuggestion}
            </p>
          )}
        </>
      )}

      <h3>向 AI 提需求 · 共享话术</h3>
      <p>
        {f.aliases.map((alias) => (
          <span key={alias}>{alias}</span>
        ))}
      </p>
      <blockquote>{f.promptExample}</blockquote>
      <button
        type="button"
        data-copy
        onClick={async () =>
          setCopy((await copyText(f.promptExample)) ? '已复制话术' : '复制受限，请手动选择')
        }
      >
        {copy}
      </button>

      <h3>上下游与演化 · 功能关系</h3>
      {(['上游', '下游'] as const).map((dir, i) => {
        const list = edges.filter((e) => (i ? e.source : e.target) === f.id);
        return (
          <div key={dir}>
            <b>{dir}</b>
            {!list.length && '　暂未记录'}
            {list.map((e) => {
              const id = i ? e.target : e.source;
              return (
                <button type="button" className="relation" key={e.id} onClick={() => go(id)}>
                  {e.kind === 'evolve' ? (i ? '演化出' : '演化自') : i ? '流向' : '来自'}　
                  {all.find((n) => n.id === id)?.title ?? id} ↗
                  <small>{e.label}</small>
                </button>
              );
            })}
          </div>
        );
      })}

      <section className="legacy">
        <h3>功能地图记录 · {STATUS_LABELS[f.status]}</h3>
        <strong>以下规划、路径与验收口径按功能地图档案保留；变更前请与当前源码及架构视图核对。</strong>
        <p>{f.summary}</p>
        <p>触发　{f.behavior.trigger}</p>
        <p>结果　{f.behavior.outcome}</p>
        <p>兜底　{f.behavior.fallback}</p>
        <h3>代码入口</h3>
        {f.codeRefs.map((r) => (
          <p key={`${r.path}-${r.role}`}>
            <code>{r.path}</code>
            <br />
            {LAYER_LABELS[r.layer]} · {r.role}
          </p>
        ))}
        <h3>验收方式 · {f.harness.label}</h3>
        <p>{f.harness.detail}</p>
        {f.verifyRefs.map((v) => (
          <p key={v}>{v}</p>
        ))}
      </section>
    </section>
  );
}

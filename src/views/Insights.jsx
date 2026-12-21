import { useMemo } from 'react';
import { Card, PageHead } from '../components/ui.jsx';
import { Bars, Spark } from '../components/charts.jsx';
import { buildInsights } from '../lib/deepInsights.js';
import { fmtDate, dayName } from '../lib/format.js';

export default function Insights({ d }) {
  const ins = useMemo(() => buildInsights(d), [d]);
  const count = ins.sections.reduce((s, x) => s + x.items.length, 0);
  const jump = (id) => document.getElementById('ins-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="page insights">
      <PageHead title="Insights" sub={`${count} findings written from your data · ${dayName(ins.generated)} ${fmtDate(ins.generated, true)} · rebuilt every refresh`} />

      <div className="bento">
        <Card span="s8" className="ins-head">
          <span className="eyebrow">The short version</span>
          <p className="ins-headline">{ins.headline}</p>
        </Card>
        <Card span="s4" className="ins-actions" delay={0.05}>
          <span className="eyebrow">This week, do this</span>
          <ol>{ins.actions.map((a, i) => <li key={i}>{a}</li>)}</ol>
        </Card>
      </div>

      <nav className="ins-nav" aria-label="Insight sections">
        {ins.sections.map((s) => <button key={s.id} className="chip" onClick={() => jump(s.id)}>{s.title} <span className="muted">{s.items.length}</span></button>)}
      </nav>

      {ins.sections.map((s) => (
        <section key={s.id} id={'ins-' + s.id} className="ins-section" aria-labelledby={'h-' + s.id}>
          <div className="ins-sec-head">
            <h2 id={'h-' + s.id}>{s.title}</h2>
            <p>{s.lede}</p>
          </div>
          <div className="bento">
            {spans(s.items).map(({ it, span }, i) => (
              <Card key={i} span={span} delay={Math.min(i * 0.03, 0.2)} className={`ins-card tone-${it.tone}`}>
                <div className="ins-top">
                  <h3><span className="ins-dot" aria-hidden="true" />{it.title}</h3>
                  <div className="ins-stat"><b>{it.stat}</b><span>{it.unit}</span></div>
                </div>
                <div className={it.bars ? 'ins-split' : ''}>
                  <p className="ins-body">{it.body}</p>
                  {it.bars && (
                    <Bars data={it.bars.map((b) => ({ label: b.label, short: b.short, values: { v: b.v } }))} keys={[{ key: 'v', color: '#fff', label: it.title }]}
                      target={it.target} height={170} highlightLast={false} format={(v) => `${v.toFixed(1)} ${it.barUnit}`} ariaLabel={it.title} />
                  )}
                </div>
                {it.spark && it.spark.length > 2 && <div className="ins-spark"><Spark values={it.spark} color="#fff" width={260} height={40} /></div>}
              </Card>
            ))}
          </div>
        </section>
      ))}

      <p className="muted small ins-foot">These are rules of thumb worked out from your own numbers, not medical advice. Thresholds used: easy runs under 85% of your threshold heart rate, load ratio sweet spot 0.8 to 1.3, shoes checked from 600 km, sleep target from config.json.</p>
    </div>
  );
}

// Half-width cards pair up; a half-width card with no partner goes full width so there are no gaps.
function spans(items) {
  const out = [];
  let i = 0;
  while (i < items.length) {
    if (items[i].bars) { out.push({ it: items[i], span: 's12' }); i++; continue; }
    if (items[i + 1] && !items[i + 1].bars) { out.push({ it: items[i], span: 's6' }, { it: items[i + 1], span: 's6' }); i += 2; continue; }
    out.push({ it: items[i], span: 's12' }); i++;
  }
  return out;
}

// ── Phase colors (international standard) ──
const PH_COLORS = ['#e53935', '#1565C0', '#2e7d32'];
const PH_LIGHT  = ['#ffcdd2', '#bbdefb', '#c8e6c9'];

// ── Fetch data from Flask backend ──
async function calculate() {
  const slots  = parseInt(document.getElementById('slots').value);
  const phases = parseInt(document.getElementById('phases').value);

  const poleSelect = document.getElementById('poles');
  let poles;
  if (poleSelect.value === 'other') {
    poles = parseInt(document.getElementById('poles-custom').value);
    if (!poles || poles < 2 || poles % 2 !== 0) {
      document.getElementById('alert-area').innerHTML =
        `<div class="alert alert-error">⚠ Please enter a valid even pole number.</div>`;
      return;
    }
  } else {
    poles = parseInt(poleSelect.value);
  }

  if (!slots || !poles || !phases) {
    document.getElementById('alert-area').innerHTML =
      `<div class="alert alert-error">⚠ Please fill in all fields.</div>`;
    return;
  }

  clearResults();

  const res  = await fetch('/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slots, poles, phases })
  });
  const data = await res.json();

  if (data.errors && data.errors.length > 0) {
    showErrors(data.errors);
    return;
  }

  renderMetrics(data);
  renderTable(data);
  renderSlotMap(data);
  renderDiagram(data);

  // show export button
  document.getElementById('btn-export').classList.remove('hidden');
}


// ── Clear results ──
function clearResults() {
  document.getElementById('alert-area').innerHTML = '';
  ['results-card','table-card','vis-card','diagram-card'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById('btn-export').classList.add('hidden');
}


// ── Show errors ──
function showErrors(errors) {
  document.getElementById('alert-area').innerHTML =
    errors.map(e => `<div class="alert alert-error">⚠ ${e}</div>`).join('');
}


// ── Render key parameters ──
function renderMetrics(d) {
  document.getElementById('metrics').innerHTML = `
    <div class="metric">
      <div class="m-label">① q = slots / (pole x phase)</div>
      <div class="m-value">${d.q}</div>
    </div>
    <div class="metric">
      <div class="m-label">② YC = slots / pole</div>
      <div class="m-value">${d.YC}</div>
    </div>
    <div class="metric">
      <div class="m-label">③ G = (pole x phase) / 2</div>
      <div class="m-value">${d.G}</div>
    </div>
    <div class="metric">
      <div class="m-label">④ g = G / phase</div>
      <div class="m-value">${d.g}</div>
    </div>
    <div class="metric">
      <div class="m-label">⑤ gap = (2/3) x YC</div>
      <div class="m-value">${d.gap}</div>
    </div>
    <div class="metric">
      <div class="m-label">Pole pairs</div>
      <div class="m-value">${d.pole_pairs}</div>
    </div>`;
  document.getElementById('results-card').classList.remove('hidden');
}


// ── Render winding table ──
function renderTable(d) {
  const phColors = ['slots-u','slots-v','slots-w'];

  let headHTML = '<tr><th>Pole</th>';
  d.phase_labels.forEach(ph => {
    let sub = '';
    for (let i = 1; i <= d.q; i++) sub += `${ph}${i} `;
    headHTML += `<th>${sub.trim()}</th>`;
  });
  headHTML += '</tr>';
  document.getElementById('table-head').innerHTML = headHTML;

  let bodyHTML = '';
  d.rows.forEach(row => {
    const rc = row.polarity === 'N' ? 'pole-n' : 'pole-s';
    bodyHTML += `<tr class="${rc}">`;
    bodyHTML += `<td><span class="pole-badge">${row.polarity}</span></td>`;
    row.phase_cells.forEach((slots, ph) => {
      bodyHTML += `<td class="${phColors[ph]||'slots-u'}">${slots.join(' , ')}</td>`;
    });
    bodyHTML += '</tr>';
  });

  document.getElementById('table-body').innerHTML = bodyHTML;
  document.getElementById('table-card').classList.remove('hidden');
}


// ── Render slot map ──
function renderSlotMap(d) {
  let visHTML = '';
  for (let s = 1; s <= d.slots; s++) {
    const ph  = d.slot_map[s];
    const cls = ph !== undefined ? (['ph-0','ph-1','ph-2'][ph]||'') : '';
    visHTML += `<div class="slot-box ${cls}"
      title="Slot ${s}${ph!==undefined?' - Phase '+d.phase_labels[ph]:''}">${s}</div>`;
  }
  document.getElementById('slot-vis').innerHTML = visHTML;

  let legHTML = '';
  d.phase_labels.forEach((lbl,i) => {
    legHTML += `<div class="legend-item">
      <div class="legend-dot ${['dot-u','dot-v','dot-w'][i]||'dot-u'}"></div>
      Phase ${lbl}</div>`;
  });
  document.getElementById('legend').innerHTML = legHTML;
  document.getElementById('vis-card').classList.remove('hidden');
}


// ── Render winding diagram ──
function renderDiagram(d) {
  const slots  = d.slots;
  const phases = d.phases;
  const YC     = d.YC;
  const q      = d.q;
  const poles  = d.poles;

  const slotPh  = {};
  const slotPol = {};
  d.rows.forEach(row => {
    row.phase_cells.forEach((cell, ph) => {
      cell.forEach(s => { slotPh[s] = ph; slotPol[s] = row.polarity; });
    });
  });

  const coils = [];
  const seen  = new Set();
  d.rows.forEach(row => {
    row.phase_cells.forEach((cell, ph) => {
      cell.forEach((s1, rank) => {
        let s2 = s1 + YC;
        while (s2 > slots) s2 -= slots;
        const key = s1 + '-' + s2;
        if (seen.has(key)) return;
        seen.add(key);
        coils.push({ ph, s1, s2, rank });
      });
    });
  });

  const wrap = document.getElementById('winding-diagram');
  wrap.innerHTML = '';

  const leg = document.createElement('div');
  leg.style.cssText = 'display:flex;gap:20px;padding:10px 16px 6px;flex-wrap:wrap;align-items:center;';
  d.phase_labels.forEach((lbl, i) => {
    leg.innerHTML += `<div style="display:flex;align-items:center;gap:7px;font-size:12px;color:#444;">
      <div style="width:28px;height:4px;background:${PH_COLORS[i]};border-radius:2px;"></div>
      Phase ${lbl}</div>`;
  });
  leg.innerHTML += `<span style="font-size:11px;color:#999;margin-left:auto;">
    up arrow = current in (N pole) &nbsp; down arrow = current out (S pole)</span>`;
  wrap.appendChild(leg);

  const cvs = document.createElement('canvas');
  wrap.appendChild(cvs);

  const dpr     = window.devicePixelRatio || 1;
  const W       = wrap.offsetWidth || 900;
  const PAD     = 20;
  const slotW   = (W - PAD * 2) / slots;
  const slotBarH= 52;
  const arcTop  = 150;
  const arcBot  = 150;
  const poleH   = 24;
  const termH   = 52;
  const slotTop = arcTop;
  const slotBot = arcTop + slotBarH;
  const H       = arcTop + slotBarH + arcBot + poleH + termH;

  cvs.width        = W * dpr;
  cvs.height       = H * dpr;
  cvs.style.width  = W + 'px';
  cvs.style.height = H + 'px';
  cvs.style.display = 'block';

  const ctx = cvs.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  const sx   = s => PAD + (s - 0.5) * slotW;
  const midY = slotTop + slotBarH / 2;

  // pole region backgrounds
  const poleSpan = slots / poles;
  for (let p = 0; p < poles; p++) {
    const x1 = PAD + p * poleSpan * slotW;
    const x2 = PAD + (p + 1) * poleSpan * slotW;
    ctx.fillStyle = p % 2 === 0 ? '#f0f7ff' : '#fff5f0';
    ctx.fillRect(x1, 0, x2 - x1, slotBot + arcBot);
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth   = 0.5;
    ctx.strokeRect(x1, 0, x2 - x1, slotBot + arcBot);
    ctx.font         = 'bold 12px sans-serif';
    ctx.fillStyle    = p % 2 === 0 ? '#1a5fa5' : '#a0320d';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (p % 2 === 0 ? 'N' : 'S') + ' Pole ' + (p + 1),
      (x1 + x2) / 2,
      slotBot + arcBot + poleH / 2
    );
  }

  // draw coils
  const maxRank = Math.max(q - 1, 1);
  [...coils].sort((a, b) => a.rank - b.rank).forEach(c => {
    const x1  = sx(c.s1);
    const x2  = sx(c.s2);
    const lx  = Math.min(x1, x2);
    const rx  = Math.max(x1, x2);
    const col = PH_COLORS[c.ph] || '#888';
    const hf  = 1 - (c.rank / maxRank) * 0.55;
    const topH= (arcTop - 12) * hf;
    const botH= (arcBot - 12) * hf;
    const r   = Math.min(slotW * 0.5, topH * 0.25, 12);

    ctx.strokeStyle = col;
    ctx.lineWidth   = 1.8;
    ctx.lineJoin    = 'round';
    ctx.lineCap     = 'round';
    ctx.globalAlpha = 0.85;

    // top arc
    const ty = slotTop - topH;
    ctx.beginPath();
    ctx.moveTo(lx, slotTop);
    ctx.lineTo(lx, ty + r);
    ctx.arcTo(lx, ty, lx + r, ty, r);
    ctx.lineTo(rx - r, ty);
    ctx.arcTo(rx, ty, rx, ty + r, r);
    ctx.lineTo(rx, slotTop);
    ctx.stroke();

    // bottom arc
    const by = slotBot + botH;
    ctx.beginPath();
    ctx.moveTo(lx, slotBot);
    ctx.lineTo(lx, by - r);
    ctx.arcTo(lx, by, lx + r, by, r);
    ctx.lineTo(rx - r, by);
    ctx.arcTo(rx, by, rx - r, by, r);
    ctx.lineTo(rx, slotBot);
    ctx.stroke();

    ctx.globalAlpha = 1;
  });

  // slot bars
  for (let s = 1; s <= slots; s++) {
    const x   = sx(s);
    const ph  = slotPh[s];
    const pol = slotPol[s];
    const col = ph !== undefined ? PH_COLORS[ph] : '#bbb';
    const bg  = ph !== undefined ? PH_LIGHT[ph]  : '#f5f5f5';
    const bw  = slotW * 0.55;

    ctx.fillStyle = bg;
    ctx.fillRect(x - bw/2, slotTop, bw, slotBarH);
    ctx.strokeStyle = col;
    ctx.lineWidth   = ph !== undefined ? 1.8 : 0.5;
    ctx.strokeRect(x - bw/2, slotTop, bw, slotBarH);

    if (ph !== undefined) {
      ctx.fillStyle = col;
      if (pol === 'N') {
        ctx.beginPath();
        ctx.moveTo(x,     slotTop + 10);
        ctx.lineTo(x - 4, slotTop + 20);
        ctx.lineTo(x + 4, slotTop + 20);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x,     slotBot - 10);
        ctx.lineTo(x - 4, slotBot - 20);
        ctx.lineTo(x + 4, slotBot - 20);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  // slot numbers
  for (let s = 1; s <= slots; s++) {
    ctx.font         = `${Math.max(8, Math.min(11, slotW * 0.52))}px sans-serif`;
    ctx.fillStyle    = '#333';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, sx(s), midY);
  }

  // terminal labels
  const phFirst = {}, phLast = {};
  coils.forEach(c => {
    [c.s1, c.s2].forEach(s => {
      if (phFirst[c.ph]===undefined || s < phFirst[c.ph]) phFirst[c.ph] = s;
      if (phLast[c.ph] ===undefined || s > phLast[c.ph])  phLast[c.ph]  = s;
    });
  });

  const termY    = slotBot + arcBot + poleH + 8;
  const phLabels = d.phase_labels;
  for (let ph = 0; ph < phases; ph++) {
    const col = PH_COLORS[ph];
    if (phFirst[ph] !== undefined) {
      const x = sx(phFirst[ph]);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, slotBot); ctx.lineTo(x, termY); ctx.stroke();
      ctx.fillStyle = col; ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(phLabels[ph] + '1', x, termY + 2);
    }
    if (phLast[ph] !== undefined) {
      const x = sx(phLast[ph]);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, slotBot); ctx.lineTo(x, termY); ctx.stroke();
      ctx.fillStyle = col; ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(phLabels[ph] + '2', x, termY + 2);
    }
  }

  document.getElementById('diagram-card').classList.remove('hidden');
}


// ── Handle pole dropdown change ──
function handlePoleChange(select) {
  const ci = document.getElementById('poles-custom');
  if (select.value === 'other') {
    ci.style.display = 'block';
    ci.removeAttribute('disabled');
    ci.removeAttribute('readonly');
    ci.focus();
  } else {
    ci.style.display = 'none';
    ci.value = '';
  }
}


// ── Reset ──
function resetForm() {
  document.getElementById('slots').value  = '';
  document.getElementById('poles').value  = '';
  document.getElementById('phases').value = '';
  document.getElementById('poles-custom').style.display = 'none';
  document.getElementById('poles-custom').value = '';
  clearResults();
}


// ── Button listeners ──
document.getElementById('btn-calculate').addEventListener('click', calculate);
document.getElementById('btn-reset').addEventListener('click', resetForm);


// ── On page load: read poles from URL ──
window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('slots').value  = '';
  document.getElementById('phases').value = '';
  clearResults();

  const params = new URLSearchParams(window.location.search);
  const poles  = params.get('poles');

  if (poles) {
    const sel = document.getElementById('poles');
    const opt = [...sel.options].find(o => parseInt(o.value) === parseInt(poles));
    if (opt) {
      sel.value = poles;
    } else {
      sel.value = 'other';
      document.getElementById('poles-custom').style.display = 'block';
      document.getElementById('poles-custom').value = poles;
    }
  } else {
    document.getElementById('poles').value = '';
  }
});
// ── Export PDF ──
async function exportPDF() {
  const slots  = parseInt(document.getElementById('slots').value);
  const phases = parseInt(document.getElementById('phases').value);

  const poleSelect = document.getElementById('poles');
  let poles = poleSelect.value === 'other'
    ? parseInt(document.getElementById('poles-custom').value)
    : parseInt(poleSelect.value);

  // get pole calculator data from URL
  const params = new URLSearchParams(window.location.search);
  const rpm    = params.get('rpm')  || null;
  const freq   = params.get('freq') || null;
  const sync   = params.get('sync') || null;
  const slip   = params.get('slip') || null;

  const btn = document.getElementById('btn-export');
  btn.textContent = '⏳ Generating...';
  btn.disabled    = true;

  try {
    const res = await fetch('/export-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slots, poles, phases, rpm, freq, sync, slip })
    });

    if (!res.ok) {
      alert('Error generating PDF');
      return;
    }

    // download the PDF
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `winding_S${slots}_P${poles}_M${phases}.pdf`;
    a.click();
    URL.revokeObjectURL(url);

  } finally {
    btn.textContent = '⬇ Export PDF';
    btn.disabled    = false;
  }
}
// ── Pole Calculator ──
function calculatePoles() {
  const rpm  = parseFloat(document.getElementById('rpm').value);
  const freq = parseFloat(document.getElementById('freq').value);

  document.getElementById('pole-alert').innerHTML = '';
  document.getElementById('pole-result-card').classList.add('hidden');

  if (!rpm || !freq) {
    document.getElementById('pole-alert').innerHTML =
      `<div class="alert alert-error">⚠ Please enter RPM and Frequency.</div>`;
    return;
  }

  if (rpm <= 0) {
    document.getElementById('pole-alert').innerHTML =
      `<div class="alert alert-error">⚠ RPM must be greater than 0.</div>`;
    return;
  }

  // ── Formula: P = (120 × f) / RPM ──
  const rawP  = (120 * freq) / rpm;
  let   poles = Math.round(rawP);
  if (poles % 2 !== 0) poles += 1;
  if (poles < 2) poles = 2;

  const syncRPM = (120 * freq) / poles;
  const slip    = (((syncRPM - rpm) / syncRPM) * 100).toFixed(1);

  // ── Show results ──
  document.getElementById('val-poles').textContent      = poles;
  document.getElementById('val-sync').textContent       = syncRPM.toFixed(0) + ' RPM';
  document.getElementById('val-slip').textContent       = slip + '%';
  document.getElementById('val-pole-pairs').textContent = poles / 2;

  document.getElementById('pole-result-card').classList.remove('hidden');

  // save for use in Step 2
  window._calculatedPoles = poles;
}


// ── Go to Step 2 with poles in URL ──
function usePoles() {
  const poles = window._calculatedPoles;
  if (!poles) {
    document.getElementById('pole-alert').innerHTML =
      `<div class="alert alert-error">⚠ Please calculate poles first.</div>`;
    return;
  }
  window.location.href = '/winding?poles=' + poles;
}


// ── Reset ──
function resetPole() {
  document.getElementById('rpm').value  = '';
  document.getElementById('freq').value = '';
  document.getElementById('pole-result-card').classList.add('hidden');
  document.getElementById('pole-alert').innerHTML = '';
  window._calculatedPoles = null;
}


// ── Button listeners ──
document.getElementById('btn-calc-pole').addEventListener('click', calculatePoles);
document.getElementById('btn-reset-pole').addEventListener('click', resetPole);
document.getElementById('btn-use-poles').addEventListener('click', usePoles);


// ── Enter key to calculate ──
document.getElementById('rpm').addEventListener('keydown', e => {
  if (e.key === 'Enter') calculatePoles();
});
document.getElementById('freq').addEventListener('change', () => {
  if (document.getElementById('rpm').value) calculatePoles();
});
async function runConcurrentApiCalls() {
  const API_URL = "http://localhost:3333/recharge-request?uid=5&token=63873ed4013b3796f5a0ba40047bd2ea388eb1416733b1933a4dc09c7ef476ac&accountNumber=8303565574&amount=25&operator=AT01&reqId=con003";
  const TOTAL_CALLS = 15;

  console.log(`Starting ${TOTAL_CALLS} simultaneous API calls...\n`);

  const overallStart = performance.now();

  // Create all 20 promises at once (simultaneously)
  const promises = Array.from({ length: TOTAL_CALLS }, (_, i) => {
    const callIndex = i + 1;
    const startTime = performance.now();

    return fetch(`${API_URL}`)
      .then(async (res) => {
        const data = await res.json();
        const endTime = performance.now();
        const duration = (endTime - startTime).toFixed(2);
        return { callIndex, duration, status: res.status, success: true };
      })
      .catch((err) => {
        const endTime = performance.now();
        const duration = (endTime - startTime).toFixed(2);
        return { callIndex, duration, status: "ERROR", success: false, error: err.message };
      });
  });

  // Wait for all to complete
  const results = await Promise.all(promises);

  const overallEnd = performance.now();
  const totalTime = (overallEnd - overallStart).toFixed(2);

  // Sort by completion time for display
  results.sort((a, b) => a.duration - b.duration);

  console.log("Results (sorted by duration):");
  console.log("=".repeat(50));

  results.forEach(({ callIndex, duration, status, success }) => {
    const bar = "█".repeat(Math.round(duration / 50));
    const icon = success ? "✓" : "✗";
    console.log(
      `${icon} Call #${String(callIndex).padStart(2, "0")} | ${String(duration).padStart(7)}ms | HTTP ${status} | ${bar}`
    );
  });

  console.log("=".repeat(50));
  console.log(`\nTotal wall-clock time: ${totalTime}ms`);
  console.log(`Average per call:      ${(results.reduce((s, r) => s + parseFloat(r.duration), 0) / TOTAL_CALLS).toFixed(2)}ms`);
  console.log(`Fastest call:          ${results[0].duration}ms (#${results[0].callIndex})`);
  console.log(`Slowest call:          ${results[results.length - 1].duration}ms (#${results[results.length - 1].callIndex})`);

  const sumDurations = results.reduce((s, r) => s + parseFloat(r.duration), 0);
  console.log(`\nIf sequential, estimated time: ~${sumDurations.toFixed(0)}ms`);
  console.log(`Actual wall-clock time:         ~${totalTime}ms`);
  console.log(`\n→ Speedup factor: ~${(sumDurations / parseFloat(totalTime)).toFixed(1)}x faster than sequential`);
}

runConcurrentApiCalls();
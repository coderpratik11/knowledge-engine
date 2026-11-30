## Learning objectives

Estimate request rates, concurrency, storage growth, and bandwidth from explicit assumptions; use dimensional analysis; and identify which estimates require measurement rather than intuition.

## Why estimate workload?

Architecture choices depend on the load the system must handle. Database size, cache capacity, queue depth, network links, CPU count, and replication strategy cannot be selected responsibly without some model of demand.

Early estimates do not need to be exact. Their purpose is to expose orders of magnitude, key assumptions, and likely bottlenecks. They should be refined with production measurements as evidence becomes available.

## Convert daily volume to average request rate

If a service receives \(N\) requests per day, its average request rate is:

\[
R_{avg}=\frac{N}{86,400}\quad\text{requests/second}
\]

For 8.64 million requests per day:

\[
R_{avg}=\frac{8,640,000}{86,400}=100\;\text{requests/second}
\]

Average load is not peak load. If the peak-to-average ratio is assumed to be 5, peak traffic would be approximately 500 requests per second. That ratio must be validated from traffic patterns rather than treated as a universal constant.

## Estimate concurrency using Little's Law

For a stable system, Little's Law states:

\[
L=\lambda W
\]

where \(L\) is the average number of items in the system, \(\lambda\) is arrival rate, and \(W\) is average time in the system.

If a service receives 500 requests/s and average service time is 0.2 s, average in-flight requests are approximately:

\[
L=500\times0.2=100
\]

This is an average under the law's assumptions, not a safe maximum concurrency setting. Bursts, queues, tail latency, and service-time distributions matter.

## Estimate storage growth

A first-order storage model is:

\[
\text{raw growth/day} = \text{objects/day}\times\text{average object size}
\]

If 100,000 objects are created each day at an average of 2 MB, raw growth is about 200,000 MB/day, or roughly 200 GB/day using decimal units. Replication, metadata, indexes, compression, erasure coding, retention, and backups change physical capacity requirements.

State the unit convention. GB often means decimal gigabytes (10^9 bytes), while GiB means binary gibibytes (2^30 bytes).

## Estimate network bandwidth

For 500 requests/s with an average response payload of 100 KB, response payload throughput is:

\[
500\times100\;KB/s=50,000\;KB/s\approx50\;MB/s
\]

That is approximately 400 Mb/s before protocol overhead, request traffic, replication traffic, retransmissions, and burst headroom. Distinguish bytes from bits and payload from wire rate.

## Capacity is not just a single number

A complete workload model should include:

- Average and peak request rates.
- Request and response size distributions.
- Read/write ratio.
- Concurrent connections and in-flight work.
- Data growth and retention period.
- Geographic distribution and locality.
- Burst duration and seasonality.
- Dependency amplification, retries, and fan-out.

## Engineering connection

For a GPU inference platform, workload estimation includes request rate, prompt and output token distributions, model size, KV-cache demand, batching, GPU memory, host-device transfer, and network traffic. Requests per second alone cannot predict required accelerator capacity.

## Knowledge check

1. Convert 17.28 million requests/day to average requests per second.
2. At 250 requests/s and 400 ms average response time, estimate average in-flight requests.
3. Estimate daily raw storage growth for 50,000 objects/day at 4 MB each.
4. Explain why a 1 Gb/s link may be insufficient even if average payload throughput is 700 Mb/s.
5. Name at least five workload dimensions besides request rate.

## Practical investigation

Use this small Python model and change the assumptions:

```bash
python3 - <<'PY'
requests_per_day = 17_280_000
peak_to_average = 4
average_latency_seconds = 0.15
average_payload_kb = 80

average_rps = requests_per_day / 86_400
peak_rps = average_rps * peak_to_average
in_flight = peak_rps * average_latency_seconds
payload_mb_s = peak_rps * average_payload_kb / 1024

print(f"average RPS: {average_rps:,.1f}")
print(f"estimated peak RPS: {peak_rps:,.1f}")
print(f"average in-flight at peak: {in_flight:,.1f}")
print(f"payload throughput: {payload_mb_s:,.1f} MiB/s")
PY
```

Write down which values are inputs, which are derived, and which assumptions would need production telemetry.

## Further reading

- *Systems Performance*, Brendan Gregg, capacity and performance analysis concepts.
- Google SRE Book: https://sre.google/sre-book/table-of-contents/
- AWS Well-Architected Framework: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html

## Mastery evidence

- **Level 1:** Explain RPS, concurrency, storage growth, bandwidth, and units.
- **Level 2:** Build a transparent workload estimate in a script or spreadsheet.
- **Level 3:** Diagnose flawed assumptions and reconcile estimates with measured telemetry.
- **Level 4:** Defend a capacity model, headroom policy, and scaling plan under uncertainty.

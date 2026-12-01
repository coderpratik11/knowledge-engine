---
id: architecture-cache-organization
domain: architecture
subject: memory-hierarchy
module: cache-design
title: "Cache Organization: Indexing, Associativity and Replacement"
slug: cache-organization-indexing-associativity-replacement
status: available
difficulty: advanced
prerequisites:
  - architecture-out-of-order-execution
unlocks:
  - architecture-cache-coherence-false-sharing
  - architecture-address-translation-tlb
  - architecture-prefetching-mlp
  - architecture-numa-topology
  - architecture-pmu-topdown-roofline
related_topics:
  - architecture-out-of-order-execution
  - architecture-branch-prediction-speculation
related_domains: [operating-systems, virtualization, security, performance-engineering, system-design]
labs:
  - a03-lab1-latency-staircase        # measured locally
  - a03-lab2-associativity-probe      # measured locally
  - a03-lab3-power-of-two-pitch       # measured locally
  - a03-lab4-replacement-fingerprint  # measured locally (+ one design correction, documented)
  - a03-sim-replacement-policies      # simulated, not hardware
  - a03-lab5-pmu-miss-accounting      # requires bare-metal PMU, NOT executed
assessment_requirements:
  explain: "Decompose an address into tag/index/offset for a given geometry and say which accesses conflict."
  demonstrate: "Recover the capacity and associativity of L1 and L2 on your machine from timing alone, and show the effect of page size on the L2 result."
  diagnose: "Given a loop that is slow only for certain array dimensions, identify the conflicting set mapping and fix it."
  architect: "Choose layout, blocking and padding for a data structure and defend it against a measured reported-versus-usable cache capacity."
---

# Cache Organization: Indexing, Associativity and Replacement

> **Evidence labels** (same as A01 and A02)
> **[Established]** published, architecture-level fact. **[Impl]** differs by microarchitecture. **[Measured]** produced by code in this lesson on the hardware stated. **[Simulated]** produced by a model, never hardware. **[Hypothetical]** constructed scenario. **⚠** not verified against a primary source in this pass.

## Assumed background

A01 (window, MLP, load-to-use latency) and basic cache vocabulary (hit, miss, line, write-back). Linked background:

- Ulrich Drepper, *What Every Programmer Should Know About Memory* (Red Hat, version 1.0, 21 Nov 2007): the CPU-caches part (also published as LWN part 2, 1 Oct 2007) and section 6.2 "Cache Access". https://www.akkadia.org/drepper/cpumemory.pdf ; https://lwn.net/Articles/252125/ . **It is from 2007.** Concepts hold; specific sizes and latencies do not.
- Hennessy & Patterson, *Computer Architecture: A Quantitative Approach*, memory-hierarchy chapter. ⚠ URL not retrieved.

---

## 1. Problem statement: four symptoms

1. **The 15× column walk.** Summing a 1,024-row float matrix by columns takes 0.72 ns per element with a row pitch of 4,128 bytes, and 10.8 ns per element with a pitch of exactly 4,096 bytes, on the same machine, with the same instructions and the same amount of data. **[Measured]** Lab 3. Row-order traversal is unaffected. The bug is in *which addresses collide*, not how many are touched.
2. **The working set that "fits" and is slow.** The machine reports a 504 MiB L3, yet a random pointer chase hits DRAM-class latency (~150 ns) by 32 MB. **[Measured]** Lab 1. Reported capacity and usable capacity are different quantities.
3. **Same cache, different order, different hit rate.** Accessing 13 to 24 lines that map to one 12-way set gives roughly 40–60% estimated hits in a sequential order and about 10–15% in a shuffled order. **[Measured]** Lab 4. Hit rate is a property of the *access sequence together with* geometry, replacement policy and prefetchers.
4. **The cache as an attack surface.** An attacker who knows the set mapping can evict a victim's line by touching `ways` lines of its own. This is the same arithmetic as symptom 1, used on purpose (§12).

All four reduce to one question: *given an address, which cache sets and ways can hold it, and who gets evicted when it arrives?*

---

## 2. Mental model

A cache is a **hash table with fixed-size buckets and a hard-wired hash**.

- The **line** (64 bytes on x86; **[Measured]** sysfs `coherency_line_size` = 64 here) is the unit of storage and transfer.
- The **set** is the bucket, selected by the *index bits* of the address.
- The **ways** are the slots in the bucket. A line may live in any way of *its* set and nowhere else.
- The **tag** (remaining upper address bits) distinguishes which line currently occupies a way.
- **Replacement policy** picks which way to evict when a set is full.

```
 address bits:   | tag (upper bits) | index (log2 sets) | offset (log2 line) |
                                         │
              selects 1 set of W ways ◄──┘
              compare tag against all W ways in parallel
              hit  → return data from that way
              miss → pick victim (policy), fetch line, replace
```

```mermaid
flowchart LR
  A[Load address] --> S[Split: tag / index / offset]
  S --> L1[L1D: 64 sets x 12 ways]
  L1 -- hit --> D[Data to core]
  L1 -- miss --> MSHR[Allocate miss buffer<br/>see A01 fill buffers]
  MSHR --> L2[L2: 2048 sets x 16 ways<br/>physically indexed]
  L2 -- miss --> L3[L3 slice chosen by hash of address]
  L3 -- miss --> MEM[Memory controller / DRAM]
  MEM --> FILL[Fill: choose victim, write back if dirty]
```

Numbers in the diagram are the geometry the lab guest reported (§6), shown as an example. Three consequences drive the lesson:

- **Two addresses conflict only if they share index bits.** Conflict is therefore a function of address *arithmetic*, which makes it predictable and fixable.
- **Capacity is not what matters for conflicts. Per-set occupancy is.** A 48 KB cache can thrash on 13 lines.
- **Replacement is a prediction** about which resident line will be reused last. When the prediction is wrong, it is wrong for entire access patterns (§4.4).

---

## 3. Fundamental principles

1. **Locality is the reason caches work.** Temporal locality (reuse) and spatial locality (neighbours within a line). Cache misses are the price of violating one of them. [Established]
2. **The three Cs.** Misses are *compulsory* (first touch), *capacity* (working set exceeds the cache even if it were fully associative) or *conflict* (set too crowded although total capacity suffices). Conflict misses are what associativity trades against. (Hill's classification. ⚠ original citation not retrieved.) Multiprocessors add *coherence* misses (A04).
3. **Associativity is a cost/benefit dial.** Direct-mapped (1 way): fastest, cheapest, worst conflicts. Fully associative: no conflicts, but every way's tag must be compared and the structure is power- and latency-hungry. Real L1s sit at 8 to 12 ways. [Established; the exact numbers are Impl.]
4. **Hit time, miss rate and miss penalty are coupled.** Bigger or more associative caches lower miss rate but raise hit time. That is why the hierarchy has levels (§5.1). [Established]
5. **Virtual vs physical indexing is an OS interface.** If index bits lie within the page offset, the cache can be indexed by the *virtual* address in parallel with TLB lookup without aliasing; beyond the page offset, indexing uses *physical* bits that the OS chose. §4.2 shows both in the lab.

---

## 4. Internal mechanism

### 4.1 Address decomposition, with a real geometry
For a cache of capacity `C`, line size `L`, ways `W`:

```
sets = C / (W × L)          offset bits = log2 L          index bits = log2 sets
way size = C / W = sets × L (bytes between two addresses that share a set, at minimum)
```

**[Measured]** (sysfs, lab guest): L1D 48 KB, 12 ways, 64 sets, 64 B lines. So offset = 6 bits, index = 6 bits, way size = 4,096 B. Any two addresses 4,096 B apart land in the same L1 set. This is the root of Lab 3.

**Why 12 ways?** The L1 index bits (6 to 11) lie entirely inside a 4 KiB page offset. The L1 can therefore be indexed with the virtual address *while* the TLB translates, and no two virtual aliases of one physical line can land in different sets. Capacity growth then has to come from more ways, not more sets: 48 KB = 12 ways × 4 KB. [Established design constraint (the VIPT alias-free condition); that this explains this specific CPU's choice is my inference.]

### 4.2 Physical indexing: the OS decides part of your set
**[Measured]** L2: 2 MB, 16 ways, 2,048 sets. Index bits 6 to 16. Bits 12 to 16 are **above the page offset**, so with 4 KiB pages they come from the *physical frame number*, chosen by the kernel's allocator, not by your program. Five uncontrolled bits mean 32 "page colors". With a **2 MiB huge page**, bits 0 to 20 of the virtual and physical address are identical, so the program controls all L2 index bits.

Lab 2 shows exactly this: stride-128 KB accesses produce a sharp L2 associativity step at K=17 with huge pages and *none* with 4 KiB pages, because without huge pages the physical addresses scatter across L2 sets. Page coloring in the OS is a known technique to control this; whether and when Linux does it is Impl. ⚠ I did not verify the current Linux behaviour in this pass.

### 4.3 Shared last-level caches are sliced
A large L3 is built from **slices** (on Intel, associated with per-core CBo/CHA agents), and a hash of the physical address chooses the slice. The hash is not documented by the vendor and has been reverse-engineered for some parts. ⚠ I did not retrieve those papers. The uops.info cache page lists slice counts, sets per slice and way size for several Intel generations. For example, one listed part has an 8 MB, 16-way L3 with 8 slices of 1,024 sets each (8 × 1,024 × 16 × 64 B = 8 MB). ⚠ I did not confirm which CPU that entry belongs to; read the page for the exact figures. https://uops.info/cache.html

Consequences: (1) you cannot choose an L3 set from userspace by simple arithmetic; (2) the reported L3 size is a *socket-wide* property; what one tenant can effectively use depends on co-runners and any partitioning (§9, E06).

### 4.4 Replacement policies
When a set is full, a victim must be chosen. The policy is a *prediction of the re-reference order*.

- **True LRU.** Evict the least recently used. Optimal for strong recency locality. Costs state that grows quickly with associativity, so wide caches do not implement it exactly. [Established]
- **Tree-PLRU.** `W−1` bits per set arranged as a binary tree whose bits point away from recently used halves. Approximates LRU cheaply, and is *not* LRU: some access orders evict a line that LRU would keep. The uops.info measurements report **Tree-PLRU for the L1D of Coffee Lake** (and similar) among the policies they identify. [Impl; https://uops.info/cache.html]
- **Random.** Needs no per-line state. Degrades gracefully: for uniform random access over `K > W` lines the hit rate is about `W/K`.
- **QLRU and variants.** uops.info describes L2 and L3 policies of recent Intel parts by a parameterised "QLRU" family (e.g. names such as `QLRU_H00_M1_R2_U1`) with age bits and specified hit/miss/replace/update behaviour, and reports **set dueling** between policies in L3 on some generations. [Impl; read the source for definitions.]
- **RRIP.** Jaleel et al. (ISCA 2010, *ACM SIGARCH Computer Architecture News* 38(3), pp. 60–71, doi:10.1145/1815961.1815971). Each line carries a small *re-reference prediction value* (2 bits). LRU can be viewed as always predicting "near-immediate re-reference" on insertion and on hits; **SRRIP** inserts with an intermediate prediction so that single-use (scan) lines are evicted before reused ones; **BRRIP** inserts most lines with a distant prediction; **DRRIP** chooses between them using **set dueling**. The paper notes that SRRIP still thrashes when the reuse interval exceeds the cache. https://dl.acm.org/doi/10.1145/1815961.1815971 ⚠ I retrieved only secondary summaries of the paper's text and not the PDF itself; verify before quoting.

**Which policy does your CPU use?** Vendors rarely document this. Abel & Reineke (RTAS 2013, pp. 65–74, doi:10.1109/RTAS.2013.6531080) showed how to infer permutation-based policies from measurements, and nanoBench (arXiv:1911.03282) with its cache analyzer produced the uops.info policy tables. **Do not state a replacement policy for a CPU without citing a measurement for that exact microarchitecture.**

### 4.5 Write policy and fill
Mainstream x86 data caches are **write-back, write-allocate**: a store miss first fetches the line (a *read for ownership*), then modifies it in the cache. A dirty line costs an extra write to the next level when evicted, so write-heavy streaming code pays roughly double traffic unless it uses non-temporal (streaming) stores that bypass the cache (Drepper, section 6.2). Stores sit in the store buffer until retirement (A01 §4.5) before touching the cache.

### 4.6 Miss handling and parallelism
A miss allocates a **miss-status/fill buffer** entry. The number of these bounds how many misses overlap (the K scaling in A01 Lab 2). A second access to a line already being fetched merges with the pending entry rather than starting a new fetch. [Established; sizes Impl]

### 4.7 Prefetchers change what the cache sees
Hardware prefetchers fill lines *before* the demand access, so a miss counted without prefetchers may be a hit with them. Lab 4 shows how a constant-stride order produces many more hits than the same lines in shuffled order. Prefetching is the subject of A08.

---

## 5. Formal model

### 5.1 Average memory access time (AMAT)
```
AMAT = t_L1 + m_L1 × ( t_L2 + m_L2 × ( t_L3 + m_L3 × t_mem ) )
```
where `m_x` are *local* miss rates. **[Measured]** per-level load-to-use latencies from Lab 1 (this VM, ≈3.7 GHz inferred in A01): L1 ≈ 1.3 ns (~5 cycles), L2 ≈ 4.7 ns (~17 cycles), L3 region ≈ 35 ns, DRAM region ≈ 150 to 240 ns. For a *dependent* chain this is almost exactly the time per load; for independent loads, MLP divides it (A01 §5.4).

### 5.2 Which sets does a strided access hit?
Take stride `S = m × L` bytes (a multiple of the line size) over a cache with `sets` sets (a power of two) and **index taken from contiguous address bits**:

```
distinct sets touched   = sets / gcd(sets, m)
lines per touched set   = K × gcd(sets, m) / sets      (K accesses, spread evenly)
conflict thrash         ⇔  lines per touched set > W   (for cyclic reuse under LRU-like policies)
```

Worked examples **[Hypothetical numbers, derived from the measured geometry]**:

- L1: `sets = 64`. Row pitch 4,096 B → `m = 64` → `gcd = 64` → **1 set**. 1,024 column elements into one 12-way set: thrash. (Lab 3: 10.8 ns/elem.)
- Pitch 4,128 B → `m = 64.5`, not an integer multiple of the line size, so addresses spread across sets: no thrash. (Lab 3: 0.72 ns.)
- L2 with contiguous physical addressing: `sets = 2048`, `m = 64` → `gcd = 64` → 32 sets × 16 ways = 512 lines capacity, versus 1,024 lines accessed → L2 thrashes too.

This is **why power-of-two dimensions are dangerous**, and why padding by one line fixes it.

### 5.3 Reuse distance
For a fully associative LRU cache of `C` lines, an access hits iff fewer than `C` *distinct* lines were touched since the previous access to that line (the reuse or stack distance; Mattson et al. 1970 ⚠ citation not retrieved). For a set-associative cache apply this *per set* with `C = W`. A cyclic scan over `K` lines has reuse distance `K−1`, so under true LRU it hits 100% for `K ≤ W` and **0% for `K > W`**. That sharp cliff is the fingerprint of LRU; random replacement gives a smooth `W/K` curve instead (§14, simulation).

### 5.4 Random replacement, uniform random accesses
`P(hit) ≈ min(1, W/K)` for `K` lines contending for one `W`-way set (also what LRU gives for *uniform random* order, since recency carries no information there). Lab 4's random column follows this closely.

---

## 6. Implementation: what is stable, what varies, where to look

| Property | Stable | Varies; look up per CPU |
|---|---|---|
| 64 B line | x86 mainstream | other ISAs, some designs use larger lines or sectors ⚠ |
| Set-associative, tag compare in parallel | yes | ways, sets |
| L1 indexed within page offset | common design constraint | exceptions exist ⚠ |
| L2/L3 physically indexed | yes | slice hash, number of slices |
| Replacement policy | always some approximation | per level and per generation; set dueling in LLC on some parts |
| Inclusion (does L3 contain every L2 line?) | design choice | inclusive on some generations, non-inclusive on others ⚠ verify per CPU |

**Geometry of the lab guest [Measured, sysfs]:**

| Cache | Size | Ways | Sets | Line |
|---|---|---|---|---|
| L1D | 48 KB | 12 | 64 | 64 B |
| L1I | 64 KB | 16 | 64 | 64 B |
| L2 | 2 MB | 16 | 2,048 | 64 B |
| L3 (as reported) | 516,096 KB (≈504 MiB) | 16 | 516,096 (sets × ways × 64 B equals the reported size, so sysfs presents the whole socket-wide L3 as one cache) | 64 B |

The same guest reports CPU family 6, model 173. I believe that model number corresponds to a recent Intel Xeon generation but did not verify it ⚠, so treat any microarchitecture name as unconfirmed. **sysfs inside a VM reports what the hypervisor chooses to present, so use it as a hint and then verify it by measurement, as Labs 1 and 2 do.**

Authoritative per-generation sources: Intel's optimization manual and uops.info's measured cache pages for geometry, latency and policy; Agner Fog's microarchitecture manual for per-CPU cache sections.

---

## 7. Execution flow: one load, one miss

1. **Address generation.** The load computes its virtual address. A01's window lets other work continue.
2. **L1 lookup, TLB in parallel.** Index bits 6 to 11 select the set; the TLB (A06) supplies the physical tag. All 12 tags are compared; a match returns data. L1 hit ≈ 5 cycles here.
3. **Miss.** The load waits; a fill-buffer entry is allocated (or merged with an in-flight fetch of the same line).
4. **L2 lookup** using physical index bits 6 to 16. L2 hit ≈ 17 cycles here.
5. **L3 slice lookup.** The address hash picks a slice; the request crosses the on-die interconnect. ≈ 35 ns region here, longer than on small client parts because the interconnect is larger.
6. **DRAM.** Memory-controller queueing and DRAM timing (A07). ≈ 150 to 240 ns here (includes VM and TLB effects).
7. **Fill.** The line is installed in the requesting level(s); the replacement policy picks a victim; a dirty victim is written back; dependent µops wake (A01).

A **store** follows the same path with an ownership request (RFO), leaving the line modified.

---

## 8. Boundary conditions

- **Power-of-two strides and pitches.** §5.2 and Lab 3. Also: several arrays whose base addresses are all multiples of 4 KB, accessed in lockstep (`a[i], b[i], c[i]`), map element *i* of each array to the same set; with enough arrays this exceeds the ways.
- **The capacity cliff.** In Lab 1 the cost jumps from 4.7 ns to ~21–28 ns at exactly 2 MB, the L2 size, and again past ~16 MB. Real code with a working set slightly larger than a level shows *worse* than the average of the two neighbours when the policy is LRU-like.
- **Reported vs usable capacity.** (§1 symptom 2.) The cache is shared. Co-tenants and partitioning reduce what you get; neither shows in sysfs.
- **Page-size dependence.** L2/L3 conflict behaviour depends on physical page placement (Lab 2). A benchmark can behave differently between runs because the kernel handed out different frames. ⚠ I observed a *control* (no L2 step with 4 KiB pages), not run-to-run variance; treat variance as a hypothesis to test.
- **Line-crossing accesses.** An access spanning two lines costs two lookups. ⚠ penalty is CPU-specific.
- **4K aliasing.** A load whose address matches a *preceding* store's low 12 bits can be falsely treated as dependent on it until the full address is compared. [Impl ⚠ from memory; confirm against the Intel optimization manual before teaching specifics.]
- **SMT.** Hyperthreads share the L1 and L2, so a sibling halves your effective capacity and can add conflict misses.
- **Cold caches.** After a context switch, migration or VM migration, caches are cold; a service's latency spike can be a cold-cache effect, not a code regression.

---

## 9. Failure scenarios

1. **Power-of-two matrices and FFTs.** Fix: pad the leading dimension (Lab 3: 4,096 → 4,160 bytes), block/tile the loops, or transpose. The padding amount is one line or a small odd multiple of lines.
2. **Lockstep arrays and structure-of-arrays.** Several large arrays allocated with identical alignment. Fix: offset base addresses by non-multiples of the way size, or interleave into one structure.
3. **Slightly-too-big working sets.** Cache-blocking sized to the *reported* capacity but running where usable capacity is smaller. Fix: size blocks to a conservative fraction and measure on the deployment hardware.
4. **Scan pollution.** A one-pass streaming read (a log scan, a bulk copy) evicts hot data. Fix: non-temporal accesses where available, separate caches in software, or rely on scan-resistant hardware policies, whose protection is partial (simulation C below).
5. **Noisy neighbour in the LLC.** One VM's streaming workload shrinks another VM's effective L3. Fix: hardware cache partitioning where available (Intel RDT/CAT via the kernel's resctrl interface ⚠ not retrieved), CPU/LLC-aware placement. Cross-link E06.
6. **Cache-timing side channels.** (§12.)
7. **Misread benchmark.** Conclusions about "L1 size" or "policy" drawn from a sequential or constant-stride access pattern that a prefetcher is following (Lab 4). Always test with a shuffled order.

---

## 10. Diagnostic techniques

### 10.1 Without a PMU (what I ran)
- **Pointer-chase latency vs working-set size** (Lab 1) reveals capacities and latencies, and the *effective* capacity in a shared environment.
- **Same-set probing at a stride** (Lab 2) reveals associativity. Use stride = way size; the number of lines at which the latency steps up equals the ways.
- **Dependent loads must really be dependent**, and the access order must defeat prefetchers. My first version of Lab 4 folded its own dependency away at compile time and was dominated by RNG cost; I corrected both. Always inspect or sanity-check the baseline (K well inside L1 should be at L1 latency).

### 10.2 With a PMU
```bash
# Illustrative. Generic event names are mapped differently per CPU and perf version. ⚠
perf stat -e L1-dcache-loads,L1-dcache-load-misses,LLC-loads,LLC-load-misses ./prog
perf stat -M TopdownL1 ./prog           # Backend Bound / Memory Bound share
perf mem record ./prog && perf mem report   # load addresses and latency, if supported ⚠
```
Interpret by level: L1 misses with L2 hits cost ~17 cycles here; LLC misses cost ~DRAM. Compare the miss **rate** against what working-set arithmetic (§5) predicts. A large gap points to conflict misses, not capacity.

### 10.3 Topology and simulation
```bash
lscpu; getconf -a | grep -i CACHE
for i in /sys/devices/system/cpu/cpu0/cache/index*; do echo $(basename $i) \
  $(cat $i/level $i/type $i/size $i/ways_of_associativity $i/number_of_sets | tr '\n' ' '); done
```
Trace-driven simulators such as Valgrind's cachegrind estimate misses under a *simple modelled* cache. ⚠ I did not verify its current policy model. Use it for locality *insight*, not to predict a specific CPU's behaviour.

---

## 11. Performance implications

- **Hierarchy latency ratios** from Lab 1: L2 ≈ 3.6× L1, L3 region ≈ 27× L1, DRAM region ≈ 115× to 185× L1. One in 100 loads missing to DRAM adds more average time than everything else in a tight loop.
- **Conflicts cost like capacity misses**, even when the data is tiny (13 lines can thrash a 48 KB cache).
- **Blocking works** when the block's *per-set* occupancy stays within the ways, not merely when the block's bytes fit the capacity.
- **Write traffic.** Dirty evictions and RFOs make write-heavy code use more bandwidth than the program's own stores suggest (§4.5).
- **Layout beats tuning.** Array-of-structs vs struct-of-arrays and hot/cold field splitting are cache-line-utilization decisions. Cross-link A11 for measuring utilization.

---

## 12. Security implications

- **Timing channels.** A line's presence is observable via access time. **Prime+Probe** fills a set with `W` of the attacker's lines and later checks whether any were evicted; it requires the set-mapping and associativity knowledge this lesson develops (Lab 2 is a benign version of the same measurement). **Flush+Reload** and **Evict+Reload** use shared pages and are what Spectre PoCs use as the covert channel (Kocher et al., arXiv:1801.01203; see A02).
- **Replacement policy knowledge is an attack primitive.** *Reload+Refresh* abuses cache replacement policies to perform stealthy attacks that avoid evicting the victim's line (arXiv:1904.06278). So replacement details matter for security, not only for performance.
- **Mitigation families** (deferred to A16): partitioning (CAT, page-coloring-based isolation), disabling SMT or using core scheduling, limiting timer resolution, randomized or encrypted cache indexing in research designs. Each trades performance for isolation.
- **Cross-tenant risk in clouds.** A shared LLC is a shared resource and a channel. The usable-capacity effect in Lab 1 is the benign face of the same sharing. Cross-link E16.

---

## 13. Architectural trade-offs

| Choice | Gains | Costs |
|---|---|---|
| Higher associativity | fewer conflict misses | more tag compares, power, hit latency |
| Larger L1 | fewer L1 misses | hit latency, area (hence ways up, not sets, under the VIPT constraint) |
| Inclusive LLC | simpler coherence filtering | wasted capacity, back-invalidations |
| Non-inclusive LLC | more effective capacity | more complex snoop filtering ⚠ |
| True LRU | optimal for recency | state cost, thrashes on cyclic/scan |
| PLRU | cheap | not LRU; same cyclic cliff |
| Scan-resistant (RRIP-like) | protects reused lines at moderate scan pressure | collapses under heavy scan; needs set dueling to adapt |
| Random | trivial, graceful | no protection of hot lines |
| Shared LLC | flexible capacity | interference, side channels |
| Software page coloring | control over physical index bits | OS complexity, fragmentation |

---

## 14. Practical investigation (labs)

**Environment for all [Measured] results:** KVM guest, 1 vCPU, kernel 6.18, THP policy `madvise`, `gcc -O1/-O2`, no PMU. Clock not known; I use **≈3.7 GHz, inferred in A01 Lab 1,** only to express ns as cycles. Noise is roughly ±0.1 to 0.3 ns on small values and larger when the shared L3 or DRAM is involved. Treat results as demonstrating shape.

Shared helper:
```c
// common.h
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <time.h>
#include <sys/mman.h>
static inline double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
static void* big_alloc(size_t bytes,int huge){            // 2 MiB-aligned; THP on request
  void*p=NULL; if(posix_memalign(&p,2<<20,bytes))exit(1);
  madvise(p,bytes,huge?MADV_HUGEPAGE:MADV_NOHUGEPAGE); memset(p,1,bytes); return p; }
static uint64_t rs=88172645463325252ULL;
static inline uint64_t xr(){rs^=rs<<13;rs^=rs>>7;rs^=rs<<17;return rs;}
```

### Lab 1: Latency staircase, 4 KiB pages vs huge pages **[Measured locally]**
A random cyclic pointer chase over a working set of the stated size.

```c
// lat.c: gcc -O2 -o lat lat.c ; ./lat
#include "common.h"
static double chase(size_t bytes,int huge,long steps){
  size_t nl=bytes/64; size_t alloc=(bytes+(2u<<20)-1)&~((size_t)(2u<<20)-1);
  char*a=big_alloc(alloc,huge);
  size_t*perm=malloc(nl*sizeof(size_t)); for(size_t i=0;i<nl;i++)perm[i]=i;
  for(size_t i=nl-1;i>0;i--){size_t j=xr()%(i+1);size_t t=perm[i];perm[i]=perm[j];perm[j]=t;}
  for(size_t i=0;i<nl;i++){ *(void**)(a+perm[i]*64)=a+perm[(i+1)%nl]*64; }
  void*p=a+perm[0]*64; for(long i=0;i<steps/4;i++)p=*(void**)p;
  double t0=now(); for(long i=0;i<steps;i++)p=*(void**)p; double t=now()-t0;
  if(p==NULL)puts(""); free(perm); free(a); return t/steps*1e9; }
int main(){
  size_t kb[]={4,8,16,32,48,64,96,128,256,512,1024,1536,2048,3072,4096,8192,
               16384,32768,65536,131072,262144,524288};
  for(int k=0;k<22;k++){ size_t b=kb[k]*1024; long steps=b<=(1<<20)?20000000:6000000;
    printf("%zu  %.2f  %.2f\n",kb[k],chase(b,0,steps),chase(b,1,steps)); } }
```

| Working set (KiB) | 4 KiB pages (ns) | huge pages (ns) |
|---|---|---|
| 4 to 32 | 1.31 | 1.31 |
| 48 | 1.61 | 1.39 |
| 64 | 4.65 | 4.69 |
| 128 | 4.66 | 4.68 |
| 512 | 5.28 | 5.04 |
| 1,024 | 5.41 | 4.70 |
| 1,536 | 10.17 | 4.87 |
| 2,048 | 20.85 | 27.85 |
| 3,072 | 36.62 | 41.07 |
| 4,096 | 34.85 | 33.15 |
| 8,192 | 36.04 | 33.56 |
| 16,384 | 57.99 | 56.88 |
| 32,768 | 151.06 | 144.57 |
| 65,536 | 178.35 | 187.78 |
| 131,072 | 218.57 | 171.48 |
| 262,144 | 218.13 | 170.08 |
| 524,288 | 237.66 | 188.73 |

**Reading it.**
- **L1:** flat 1.31 ns (≈5 cycles) up to 32 KB, first deviation at 48 KB, step at 64 KB. This matches the reported 48 KB.
- **L2:** ≈4.7 ns (≈17 cycles) for 64 KB to 1 MB; the 4 KiB-page run rises at 1.5 MB (10.2 ns) while the huge-page run stays at 4.87 ns. That gap is a **TLB effect** (⚠ interpretation; a PMU would confirm), at a working set where data still fits in L2.
- **Edge at 2 MB:** 20 to 28 ns, the L2 capacity edge. The huge-page run is *worse* here (27.9 vs 20.9) and I do not have an explanation; it could be noise or interference between the data and other resident lines ⚠.
- **L3 region:** ≈ 35 ns from 3 to 8 MB, 58 ns at 16 MB.
- **Beyond 32 MB:** 145 to 240 ns. The guest reports 504 MiB of L3 yet behaves like DRAM from 32 MB. **Whatever the physical L3 is, this guest's *effective* share is a small fraction of it** (shared with co-tenants, partitioned, or both; the cause cannot be determined from inside the guest).
- **Huge pages matter for large sets:** 512 MB at 189 ns vs 238 ns (about 20% less). That figure is the TLB share of the latency here; the rest is memory latency.

### Lab 2: Associativity probe **[Measured locally]**
`K` lines at stride `S`, visited by a dependent chase in random cyclic order. If `S` equals the way size, all `K` lines map to one set.

```c
// assoc.c: gcc -O2 -o assoc assoc.c ; ./assoc <stride> <maxK> <hugepages 0|1>
#include "common.h"
static double probe(char*a,size_t S,int K,long steps){
  int*perm=malloc(K*sizeof(int));for(int i=0;i<K;i++)perm[i]=i;
  for(int i=K-1;i>0;i--){int j=xr()%(i+1);int t=perm[i];perm[i]=perm[j];perm[j]=t;}
  for(int i=0;i<K;i++)*(void**)(a+(size_t)perm[i]*S)=a+(size_t)perm[(i+1)%K]*S;
  void*p=a+(size_t)perm[0]*S; for(long i=0;i<steps/4;i++)p=*(void**)p;
  double t0=now();for(long i=0;i<steps;i++)p=*(void**)p;double t=now()-t0; if(!p)puts(""); free(perm); return t/steps*1e9;}
int main(int argc,char**argv){
  size_t S=strtoul(argv[1],0,0); int maxK=atoi(argv[2]); int huge=atoi(argv[3]);
  size_t bytes=((size_t)maxK*S+(2u<<20)-1)&~((size_t)(2u<<20)-1);
  char*a=big_alloc(bytes,huge);
  for(int K=1;K<=maxK;K++)printf("%d  %.2f\n",K,probe(a,S,K,20000000));
}
```

| K | L1 probe: stride 4,096, 4 KiB pages (ns) | L2 probe: stride 128 KB, huge pages (ns) | L2 probe control: stride 128 KB, 4 KiB pages (ns) |
|---|---|---|---|
| 12 | 1.31 | 1.70 | 3.41 |
| 13 | **4.62** | **4.25** | 6.10 |
| 16 | 4.67 | 4.69 | 6.05 |
| 17 | 4.68 | **26.60** | 6.09 |
| 18 | 4.67 | 36.10 | 6.26 |
| 20 | 4.67 | 26.99 | 6.27 |

**Reading it.**
- **L1 is 12-way**: the latency steps from 1.31 to 4.62 ns exactly when the 13th line is added, as sysfs reported.
- **L2 is 16-way**: with huge pages, a second step appears at K=17, from 4.7 ns (L2 hit) to 26 to 36 ns (L3 region). The 128 KB stride is the L2 way size (2 MB / 16). The step at K=13 in that column is the L1 set being exceeded, because 128 KB is also a multiple of 4,096.
- **The control** with 4 KiB pages shows *no* L2 step (stays ~6.1 ns): the physical frames are scattered, so the 128 KB-spaced virtual addresses do not share an L2 set. This directly demonstrates §4.2: the OS controls part of your L2 set mapping.
- Values past K=17 in the huge-page column are noisy (24 to 39 ns); I did not characterise that region ⚠.

### Lab 3: Power-of-two pitch **[Measured locally]**
1,024 rows × 1,000 used columns of `float`; row pitch varied. Column walk sums down columns; row walk sums along rows.

```c
// colwalk.c: gcc -O1 -fno-tree-vectorize -o colwalk colwalk.c
#include "common.h"
int main(){
  int R=1024, C=1000; int pitches[]={1000,1016,1024,1032,1040,1056,2048,2064};
  for(int k=0;k<8;k++){ int P=pitches[k];
    float*m=big_alloc((size_t)R*P*4+4096,0); for(size_t i=0;i<(size_t)R*P;i++)m[i]=1.0f;
    volatile float sink=0; float s=0; double t0=now();
    for(int rep=0;rep<20;rep++){ s=0; for(int c=0;c<C;c++) for(int r=0;r<R;r++) s+=m[(size_t)r*P+c]; sink+=s; }
    double tc=(now()-t0)/(20.0*R*C)*1e9;
    t0=now(); for(int rep=0;rep<20;rep++){ s=0; for(int r=0;r<R;r++) for(int c=0;c<C;c++) s+=m[(size_t)r*P+c]; sink+=s; }
    double tr=(now()-t0)/(20.0*R*C)*1e9;
    printf("%d  %d  %.3f  %.3f\n",P,P*4,tc,tr); free(m);} }
```

| Pitch (elements) | Pitch (bytes) | Column walk (ns/elem) | Row walk (ns/elem) |
|---|---|---|---|
| 1,000 | 4,000 | 1.075 | 0.852 |
| 1,016 | 4,064 | 0.714 | 0.663 |
| **1,024** | **4,096** | **10.836** | 0.574 |
| 1,032 | 4,128 | 0.722 | 0.597 |
| 1,040 | 4,160 | 0.725 | 0.588 |
| 1,056 | 4,224 | 0.917 | 0.603 |
| **2,048** | **8,192** | **10.835** | 0.615 |
| 2,064 | 8,256 | 0.733 | 0.596 |

**Reading it.** The two pitches that are multiples of 4,096 bytes are **15× slower** for column traversal. The row walk is flat, proving the effect is from address collisions, not data volume. Using §5.2: pitch 4,096 B puts all 1,024 rows of a column in one L1 set (12 ways), and 8,192 B is even worse. Pitch 4,224 B (one extra line) is already fixed, with a small residual (0.917). **Not tested:** whether the L2's 32-set restriction (§5.2) is what dominates at 10.8 ns versus the L1 effect alone; a PMU would separate them ⚠.

### Lab 4: Replacement-policy fingerprint **[Measured locally; one correction]**
`K` lines mapping to one L1 set (stride 4,096; L1 is 12-way). Three access orders over the same lines: **sequential cycle** (0,1,…,K−1,…), **uniform random with repeats**, and a **fixed random permutation cycle** (visits each line once per lap, but in an order with no constant stride). Each address depends on the previous load through an opaque zero, so loads cannot overlap.

```c
// repl.c (final harness): gcc -O1 -o repl repl.c
#include "common.h"
static volatile uint64_t zero=0;
#define NS (1<<20)
static uint16_t seq[NS];
static double run(char*a,int K,int mode,long steps){      // mode 0 sequential, 1 random, 2 permuted cycle
  if(mode==0) for(int i=0;i<NS;i++)seq[i]=i%K;
  else if(mode==1) for(int i=0;i<NS;i++)seq[i]=(uint16_t)(((xr()>>32)*(uint64_t)K)>>32);
  else { static uint16_t p[64]; for(int i=0;i<K;i++)p[i]=i;
         for(int i=K-1;i>0;i--){int j=xr()%(i+1);uint16_t t=p[i];p[i]=p[j];p[j]=t;}
         for(int i=0;i<NS;i++)seq[i]=p[i%K]; }
  for(int i=0;i<K;i++)*(volatile uint64_t*)(a+(size_t)i*4096)=0;
  uint64_t d=0; double t0=0; long j=0;
  for(long i=-steps/4;i<steps;i++){ if(i==0)t0=now();
    uint64_t v=*(volatile uint64_t*)(a+(uint64_t)seq[j]*4096+d); d=v&zero; if(++j==NS)j=0; }
  double t=now()-t0; if(d==7)puts(""); return t/steps*1e9; }
```
(Estimated L1 hit fraction = `(T_allhit + 3.36 − T) / 3.36`, using K=4 as `T_allhit` for the same order and a 3.36 ns L2-hit penalty taken from Lab 1: 4.67 − 1.31. **This conversion is an assumption.** The all-hit baseline here is ≈2.1 ns because the loop has extra work beyond the load.)

**Correction history, kept on purpose.** My first versions of this lab (a) let the compiler fold `x & 0` to a constant, which removed the load dependency, and (b) used a division and an RNG in the loop, which dominated the timing and produced a flat, uninformative table. The version above uses a precomputed sequence and an opaque-zero dependency. The modes were run in two invocations of the same harness (sequential and random from one, permuted and random from the other). The two random columns agree to within about 5 points for K=12 to 20 but **differ at the ends** (K=11: 84% vs 99%; K=24: 35% vs 57%), so treat single readings as ±15 points. I show the first run's random column.

| K | sequential cycle: est. L1 hit % | random: est. hit % | ideal random, `min(1, 12/K)` % | permuted cycle: est. hit % |
|---|---|---|---|---|
| 8 | 100 | 100 | 100 | 100 |
| 11 | 89 | 84 | 100 | 100 |
| 12 | 52 | 94 | 100 | 95 |
| 13 | 65 | 86 | 92 | **17** |
| 14 | 52 | 85 | 86 | **14** |
| 16 | 45 | 72 | 75 | **12** |
| 20 | 57 | 66 | 60 | **9** |
| 24 | 43 | 35 | 50 | 15 |

**Reading it.**
- **Random order matches the model** (§5.4) closely for K=13 to 20 (86/92, 85/86, 72/75, 66/60). K=24 (35 vs 50) deviates, but the repeat run gave 57%, so that point is most likely noise.
- **A shuffled cycle shows the LRU-like cliff:** ≈95% hits at K=12, then 9 to 17% for K≥13. A small residual of hits survives, so this is not textbook LRU; it is consistent with an approximate policy (tree-PLRU-like) ⚠.
- **The sequential cycle shows 40 to 65% hits for K>12**, which LRU, tree-PLRU and SRRIP cannot produce (see simulation A: all give 0% under a cyclic scan above the ways). The most likely explanation is that a **constant-stride order can be prefetched into L1**, supported by the fact that removing the stride (permuted cycle) removes the effect. **This is a hypothesis; a PMU prefetch counter would test it** ⚠ and I did not look at what stride range the hardware prefetcher handles.
- **Lesson:** a replacement-policy fingerprint measured with a regular access order measures *the policy plus the prefetcher*. Same lesson as A02 Lab A (predictors memorise regular patterns).
- **I did not identify this CPU's replacement policy.** The permuted-cycle data are *consistent with* an LRU-like approximation; they do not establish it.

### Simulation: replacement policies **[Simulated, not hardware]**
One 8-way set; four policies (true LRU, random, tree-PLRU, SRRIP with 2-bit RRPV, insert at 2, hit → 0).

```python
# sim.py (core of SRRIP)
class SRRIP:
    def __init__(s,w): s.w=w; s.tag=[None]*w; s.r=[3]*w
    def access(s,x):
        if x in s.tag: s.r[s.tag.index(x)]=0; return True
        while True:
            for i in range(s.w):
                if s.tag[i] is None or s.r[i]==3: s.tag[i]=x; s.r[i]=2; return False
            s.r=[v+1 for v in s.r]
```

**A) Cyclic scan over K lines, hit %:**

| K | LRU | random | tree-PLRU | SRRIP |
|---|---|---|---|---|
| 6, 8 | 100 | 100 | 100 | 100 |
| 9 | 0 | 77.8 | 0 | 0 |
| 10 | 0 | 61.5 | 0 | 0 |
| 12 | 0 | 40.5 | 0 | 0 |
| 16 | 0 | 18.8 | 0 | 0 |

**B/C) Scan resistance:** `H` hot lines reused constantly, with `ratio` one-shot scan lines inserted per hot access; hit % on the hot lines.

| H | scan:hot ratio | LRU | random | tree-PLRU | SRRIP |
|---|---|---|---|---|---|
| 4 | 1 | 72.8 | 57.0 | 100.0 | 95.2 |
| 4 | 2 | 48.2 | 40.4 | 48.2 | 74.0 |
| 4 | 4 | 25.1 | 24.2 | 25.1 | 42.2 |
| 4 | 8 | 0.0 | 11.2 | 0.0 | 0.0 |
| 6 | 1 | 53.7 | 44.7 | 66.6 | 71.6 |
| 6 | 2 | 32.8 | 30.3 | 32.8 | 49.1 |
| 6 | 4 | 16.6 | 17.1 | 16.6 | 24.9 |
| 6 | 8 | 0.0 | 7.7 | 0.0 | 0.0 |

**Reading it.**
- **A:** every *recency-based* policy cliffs to 0% on a cyclic scan above the ways; only random degrades smoothly. This is the RRIP paper's point that SRRIP still thrashes when the reuse interval exceeds the cache (as summarised in the secondary sources I retrieved).
- **B/C:** SRRIP protects the hot lines at moderate scan pressure and **collapses at ratio 8**, where random is best. Tree-PLRU's 100% at H=4, ratio=1 is **a quirk of that one interleaving**: at higher ratios it falls to exactly LRU's numbers. I had first read it as a general PLRU advantage; the sweep shows it is not. **The simulation says nothing about what your CPU does.**

### Lab 5: PMU miss accounting **[Requires bare-metal PMU. NOT executed]**
Run Labs 1 to 4 under `perf stat` with L1/LLC load-miss events. Predictions to verify: Lab 3 pitch 4,096 shows an L1 miss rate near 100% with ~0 for pitch 4,160; Lab 4 sequential-cycle shows prefetch-related fills (a hardware-prefetch event if available ⚠); Lab 1 shows LLC misses starting at the working set where latency leaves the L3 region. **If counters disagree with this lesson's model, the model is wrong or incomplete.**

### Further exercises
- **[Local experiment]** Measure the **line size** with a stride sweep (access one byte every `s` bytes over a large array, `s` = 4 to 512); the per-access time should step up and then flatten at `s` = line size. *Not run here; predict the table before running.*
- **[Conceptual]** For a 3-array triad `a[i]=b[i]+c[i]` with all arrays 4 KB-aligned, work out sets touched per iteration on a 12-way L1 and the smallest offset that avoids conflicts.
- **[Simulation]** Add a DRRIP-style set-dueling policy to `sim.py` and find where it beats SRRIP and LRU.
- **[Local experiment]** Repeat Lab 2 at stride 64 KB and 256 KB. Predict where the steps move before you look.
- **[Production-like]** Using Lab 1, measure the effective LLC share on a loaded multi-tenant host versus an idle one.
- **[Architecture assignment]** Design a tiling scheme for a matrix multiply that works for pitches that are powers of two, and justify the tile size using per-set occupancy, not total bytes.

---

## 15. Knowledge assessment

No answers inline.

**Level 1: Explain**
1. Given 32 KB, 8-way, 64 B lines, compute sets and index bits. Which two addresses 4 KB apart conflict?
2. Why can an L1 be indexed by the virtual address, but an L2 normally is not?
3. State the difference between capacity misses and conflict misses and give a code example of each.
4. Why does a cyclic scan of `W+1` lines defeat LRU completely but not random replacement?

**Level 2: Demonstrate**
5. Recover L1 capacity and associativity on your machine from timing only, and compare with sysfs.
6. Reproduce Lab 2's L2 probe and show what the 4 KiB-page control does. Explain the difference.
7. Reproduce Lab 3, then find the *smallest* padding that removes the slowdown on your hardware.

**Level 3: Diagnose**
8. A matrix routine is 12× slower for N=2048 than N=2047. Identify the cause, predict a fix, and name two measurements that would confirm it.
9. A benchmark reports your L1 as "effectively 18-way". What access-order and prefetcher artefacts could produce that? (Hint: Lab 4.)
10. Lab 1 shows DRAM-class latency at 32 MB on a machine that reports 504 MiB L3. List three explanations and one experiment that separates two of them.
11. Service latency doubles on a VM after a neighbour starts a streaming job; CPU use is unchanged. What do you measure and which hardware mechanism might you ask the platform team to enable?

**Level 4: Architect**
12. Design a hash table whose bucket array is power-of-two sized and whose entries are 64 B. Describe how you avoid set conflicts for stride patterns, and what it costs.
13. Choose tile sizes for a blocked algorithm on a machine whose usable L3 is uncertain. Defend a conservative fraction and describe the validation test you would ship with it.
14. Argue for or against software page coloring in a cloud hypervisor, covering performance determinism and the side-channel angle.

---

## 16. Further reading and references

| Source | Author / issuer | Version / date | Supports | URL |
|---|---|---|---|---|
| *What Every Programmer Should Know About Memory* | Ulrich Drepper, Red Hat | v1.0, 21 Nov 2007 | §3 mental model, §4.5 write policy, §9 | https://www.akkadia.org/drepper/cpumemory.pdf |
| "Memory part 2: CPU caches" | Ulrich Drepper, LWN.net | 1 Oct 2007 | same | https://lwn.net/Articles/252125/ |
| "Cache replacement policy and cache geometry measurements" (uops.info cache page) | A. Abel, J. Reineke et al. | retrieved Dec 2026; check page for dates | §4.3 slices, §4.4 per-generation measured policies, §6 | https://uops.info/cache.html |
| "Measurement-based modeling of the cache replacement policy", RTAS 2013, pp. 65–74 | A. Abel, J. Reineke | 2013 | §4.4 how policies are inferred | doi:10.1109/RTAS.2013.6531080 ; ⚠ PDF not retrieved |
| "nanoBench: A Low-Overhead Tool for Running Microbenchmarks on x86 Systems" | A. Abel, J. Reineke | arXiv 1911.03282 | tooling for cache and instruction microbenchmarks | https://arxiv.org/abs/1911.03282 |
| "High Performance Cache Replacement Using Re-Reference Interval Prediction (RRIP)", ISCA 2010; SIGARCH CAN 38(3):60–71 | A. Jaleel, K. Theobald, S. Steely Jr., J. Emer | 2010 | §4.4 RRIP/SRRIP/BRRIP/DRRIP | doi:10.1145/1815961.1815971 ; https://dl.acm.org/doi/10.1145/1815961.1815971 (⚠ PDF not retrieved) |
| "Reload+Refresh: Abusing Cache Replacement Policies to Perform Stealthy Cache Attacks" | (see arXiv listing; author names ⚠ not recorded in this pass) | arXiv 1904.06278 | §12 | https://arxiv.org/abs/1904.06278 |
| "Spectre Attacks: Exploiting Speculative Execution" | Kocher et al. | arXiv 2018; CACM 2020 | §12 (Flush+Reload / Evict+Reload as channel) | https://arxiv.org/abs/1801.01203 |
| *The microarchitecture of Intel, AMD and VIA CPUs* | Agner Fog | updated 2024-05-28 | per-CPU cache sections | https://mail.agner.org/optimize/microarchitecture.pdf |
| Hill, 3C model; Mattson et al., stack algorithms (1970) | M. Hill; R. Mattson et al. | 1987; 1970 | §3, §5.3 | ⚠ not retrieved; verify citations |
| Intel® 64 and IA-32 Architectures Optimization Reference Manual | Intel | check current revision | per-generation cache details, 4K aliasing, prefetchers | ⚠ not retrieved |
| Linux resctrl (Intel RDT) documentation | Linux kernel | check current | cache partitioning for noisy neighbours | ⚠ not retrieved |

**Source-quality notes.** The uops.info page is the best public source for *measured* cache geometry and policies but covers specific Intel parts. It does not cover this lab guest's CPU, which I could not identify with certainty. Drepper's paper is from 2007 and predates modern replacement policies and sliced LLCs.

---

## 17. Open items before `status: reviewed`

1. Identify the lab guest's actual CPU (verify model 173 against Intel's CPUID/model tables) and compare Lab 1 and Lab 2 with that part's published geometry.
2. Run Lab 5 and the prefetcher hypothesis test on bare metal with a PMU. Decide whether the sequential-cycle hits in Lab 4 are prefetch-driven.
3. Retrieve and verify: Hill (3C), Mattson (stack distance), Reload+Refresh authors, the Intel optimization manual's 4K-aliasing and prefetcher sections, resctrl documentation.
4. Determine whether the extra 2 MB-edge latency in the huge-page run (Lab 1) is noise.
5. Run the line-size exercise and add a measured table.
6. Add a measured run-to-run variance experiment for 4 KiB-page L2 conflicts.
7. Add per-generation geometry and policy rows from uops.info for at least two Intel generations and, if available, one AMD part.

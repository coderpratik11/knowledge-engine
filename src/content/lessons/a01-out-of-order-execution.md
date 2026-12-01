---
id: architecture-out-of-order-execution
domain: architecture
subject: core-microarchitecture
module: instruction-execution
title: Out-of-Order Execution, the ROB and Pipeline Hazards
slug: out-of-order-execution-rob-hazards
status: available
difficulty: advanced
prerequisites: []            # first topic in the collection; see "Assumed background"
unlocks:
  - architecture-branch-prediction-speculation
  - architecture-cache-organization
  - architecture-memory-consistency-atomics-fences
  - architecture-prefetching-mlp
  - architecture-pmu-topdown-roofline
related_topics:
  - architecture-branch-prediction-speculation
  - architecture-pmu-topdown-roofline
related_domains: [operating-systems, performance-engineering, security]
labs:
  - a01-lab1-dependency-chains      # measured locally
  - a01-lab2-memory-level-parallelism  # measured locally
  - a01-lab3-misprediction-cost     # measured locally
  - a01-lab4-topdown-perf           # requires bare-metal PMU, NOT executed
assessment_requirements:
  explain: "Trace one instruction from fetch to retirement and say which structure holds it at each step."
  demonstrate: "Reproduce Lab 1 and recover latency and throughput of an instruction from timings alone."
  diagnose: "Given a loop with low IPC, decide between dependency-bound, port-bound, frontend-bound, misprediction-bound and memory-bound using evidence."
  architect: "Restructure a data structure or loop to expose ILP/MLP and defend the choice against a simpler layout."
---

# Out-of-Order Execution, the ROB and Pipeline Hazards

> **Evidence labels used in this lesson**
> **[Established]** published, architecture-level fact. **[Impl]** behaviour of specific microarchitectures that changes by generation or vendor. **[Measured]** produced by code in this lesson, on the hardware stated. **[Hypothetical]** a constructed scenario. **⚠** I could not verify this against a primary source in this pass.

## Assumed background (linked, not taught)

You should already know the classic 5-stage pipeline, the x86-64 register file, what a cache miss is, and basic ILP vocabulary (RAW/WAR/WAW). If any of this is shaky, read first:

- Hennessy & Patterson, *Computer Architecture: A Quantitative Approach*, chapters on pipelining and instruction-level parallelism (current edition: 6th, 2017). ⚠ URL not retrieved in this pass; cite by title.
- Agner Fog, *The microarchitecture of Intel, AMD and VIA CPUs*, chapter 2 "Out-of-order execution" (section 2.1 "Instructions are split into µops"). https://mail.agner.org/optimize/microarchitecture.pdf (last updated 2024-05-28 in the copy retrieved).

---

## 1. Problem statement: three loops, one mystery

Three situations that look unrelated in source code, and all three are explained by this one topic.

**Case 1: the accumulator.** A loop sums a large `double` array with a single accumulator. It is compute-only and fits in L1, yet it runs at a small fraction of what the core can do. Add three more accumulators and it speeds up several times. No data changed; only the *shape of the dependency graph* did. [Established; the general effect is well known. I did not benchmark the float case in this pass. Lab 1 shows the same effect with integer multiplies.]

**Case 2: the sorted array.** A loop filters elements with a data-dependent `if`. Sorting the input first makes the *same instructions* run roughly an order of magnitude faster. **[Measured]** in Lab 3: 3.53 ns/iteration random vs 0.29 ns/iteration sorted.

**Case 3: the linked list.** Traversing a random linked list costs a full DRAM latency per node. Interleaving several independent traversals costs far less per node, even though every load still misses. **[Measured]** in Lab 2: per-load cost dropped from 172 ns to 14.6 ns on a 512 MB working set.

The shared mechanism: a modern core is a *dataflow engine wearing an in-order costume*. It fetches and retires in program order but executes in whatever order data dependencies allow. Throughput is decided by (a) the length of the critical dependency path, (b) how many independent instructions fit in the window, (c) execution port and width limits, and (d) how often the speculation that fills the window is wrong.

---

## 2. Mental model

Think of three zones separated by two queues:

```mermaid
flowchart LR
  subgraph IN1["In-order front end"]
    F[Fetch + branch predict] --> D[Decode to µops / µop cache]
    D --> R[Rename + allocate]
  end
  subgraph OOO["Out-of-order core"]
    S[Scheduler / reservation stations] --> E[Execution ports<br/>ALU, MUL, FP, load, store-addr, store-data]
    E --> W[Writeback / wakeup dependents]
    W --> S
  end
  subgraph IN2["In-order back end"]
    RO[Reorder buffer<br/>holds all in-flight µops in program order] --> RT[Retire / commit]
    RT --> SB[Store buffer drains to L1]
  end
  R --> S
  R --> RO
  E --> RO
```

- **Front end** delivers µops in program order, guessing branch directions (see A02).
- **The window** (ROB plus scheduler plus load/store queues) holds instructions that are *in flight*: fetched, not yet retired.
- **Execution** happens when an instruction's inputs are ready and a suitable port is free, regardless of program order.
- **Retirement** commits results in program order. Until an instruction retires, its effects are *speculative* and can be discarded.

The window size is the lever. A bigger window lets the core look further ahead for independent work, which is what hides latency. This is the entire economic argument for out-of-order execution.

---

## 3. Fundamental principles

1. **Only true dependencies should serialize.** A read-after-write (RAW) dependency is real: the consumer needs the value. Write-after-read (WAR) and write-after-write (WAW) are *name* dependencies caused by reusing architectural register names. Renaming removes them. [Established]
2. **Architectural state must look sequential.** Interrupts, exceptions and debuggers must observe a state that corresponds to a precise point in program order. The ROB exists to make out-of-order execution *invisible* at that boundary. [Established]
3. **Speculation is the price of a wide window.** Keeping the window full requires fetching past unresolved branches. When the guess is wrong, everything younger than the branch is discarded. [Established]
4. **Memory is the hard case.** Register dependencies are known at rename time; memory dependencies are known only after addresses are computed. This forces extra machinery (store buffer, disambiguation) and is the origin of the memory-ordering rules in A05. [Established]
5. **Throughput and latency are different quantities, tied by concurrency.** See the formal model.

Origin: Tomasulo's algorithm (IBM System/360 Model 91 floating-point unit, 1967) introduced register renaming via tags and reservation stations; the reorder buffer for precise exceptions was added by later work (Smith & Pleszkun, 1985). ⚠ Citations given from memory; URLs not retrieved in this pass, so confirm titles and years before they go into the published site.

---

## 4. Internal mechanism: following one µop

### 4.1 Fetch and decode
x86 instructions are variable length and complex. Intel and AMD cores split them into **µops** (micro-operations). A read-modify-write instruction such as `add [mem], eax` becomes several µops (load, add, store-address, store-data). Agner Fog's manuals tabulate the µop count per instruction per CPU. [Established; µop counts are Impl]

Recent cores usually serve hot code from a decoded **µop cache** instead of the legacy decoders. The details differ per generation. [Impl]

### 4.2 Rename and allocate
At rename, each µop receives:

1. **Physical registers** for its sources (looked up in a rename table that maps architectural to physical names) and a **new physical register** for its destination. This is what eliminates WAR/WAW hazards.
2. A **ROB entry**, in program order.
3. A **scheduler entry** (reservation-station slot) for µops that need to execute.
4. For loads and stores, an entry in the **load queue** or **store queue**.

**Allocation stalls** here whenever any of those resources is full. A full ROB, scheduler, load queue, store queue or physical register file all stall the front end, and the PMU reports them as different stall causes. [Established; exact structure sizes are Impl ⚠]

Some µops never reach an execution port. Zeroing idioms like `xor eax, eax` and some register moves are handled at rename ("move elimination" / "zero idiom"). Which instructions qualify varies per CPU and sometimes per microcode version. [Impl; see Agner Fog's microarchitecture manual per-CPU chapters.]

### 4.3 Schedule and execute
Each scheduler entry waits for its source operands. When a producer finishes, it *broadcasts* its result tag, waking dependents (**wakeup**). Ready µops compete for execution ports; a **select** step picks among them, roughly oldest-first, though exact policy is not publicly specified. ⚠ Execution units are clustered on **ports**, and two µops that need the same port cannot issue in the same cycle even if they target different units (Agner Fog, *Instruction tables*, introduction). [Established; port layout is Impl]

Dependent µops can issue back-to-back via **bypass/forwarding**, so the effective latency of a dependent chain is the sum of the execution latencies, plus extra cycles when crossing between certain execution domains (Agner Fog documents these "bypass delays" per CPU).

### 4.4 Writeback, completion and retirement
When a µop finishes, it marks its ROB entry complete. **Retirement** removes completed µops from the *head* of the ROB in program order, up to the retire width per cycle. Only at retirement does the architectural state advance and does an exception, if any, become visible. [Established]

**Consequence:** a single long-latency µop at the ROB head (typically a load that misses all caches) blocks retirement. Younger independent work continues to execute and fill the ROB behind it, until the ROB (or another structure) fills and the front end stalls. The core is then *window-limited*.

### 4.5 Stores
A store's data cannot go to the cache until the store retires, because it might be on a wrong path. Stores wait in the **store buffer** and drain to L1 *after* retirement. Younger loads must check older stores in the buffer: if the address matches, **store-to-load forwarding** supplies the data. If an older store's address is not yet known, the core must either wait or *speculate* that there is no conflict, which is controlled by a **memory-disambiguation predictor** (present in Intel cores since Core 2 ⚠ confirm generation) and a violation triggers a pipeline flush (a "machine clear"). [Impl]

The store buffer is also why x86 loads can pass older stores to different addresses, which is the key idea behind TSO in A05.

### 4.6 Misprediction recovery
When a branch resolves as mispredicted, all younger µops are squashed, the rename map is restored to the branch's point, and the front end is redirected. Recovery mechanism details (checkpoints vs ROB walk) differ per core. [Impl, ⚠ not enumerated here]

---

## 5. Formal model

### 5.1 Hazards in one table

| Hazard | Cause | Handled by | Residual cost |
|---|---|---|---|
| RAW (true) | consumer needs producer's value | wakeup/bypass | latency of the chain |
| WAR / WAW (name) | register-name reuse | renaming | none, until physical registers run out |
| Structural | port or unit busy | scheduler arbitration | throughput limit |
| Control | branch outcome unknown | prediction + squash | refill time per mispredict |
| Memory | unknown store address, aliasing | store buffer, disambiguation, forwarding | forwarding latency, flushes |
| Resource exhaustion | ROB, RS, LQ/SQ, PRF full | allocation stall | window-limited IPC |

### 5.2 Three performance bounds

Let a loop have `N` µops per iteration. Time per iteration is at least:

```
T_iter ≥ max( T_dep , T_port , T_width , T_window )
```

- **Dependency bound** `T_dep` = latency of the longest loop-carried dependency chain per iteration. Independent iterations overlap; chains across iterations do not.
- **Port bound** `T_port` = max over ports of (µops assigned to that port) / (issue rate of that port).
- **Width bound** `T_width` = `N` / min(rename width, retire width).
- **Window bound** `T_window`: see 5.3.

### 5.3 Little's law on the window

Little's law gives *in-flight µops = throughput × residence time*. Applied to the ROB:

```
IPC_max ≈ ROB_size / average_residence_cycles
```

This is intuition-grade, not exact, since not every µop occupies every structure for the same time. **[Hypothetical]** worked example (numbers chosen for arithmetic, not for a specific CPU): suppose the ROB holds 200 µops and a load at the head misses to DRAM with a 300-cycle latency. While it is stuck, at most ~200 younger µops can enter, so over a 300-cycle stall the sustained rate is at most `200/300 ≈ 0.67 µops per cycle` unless the ROB contains *other* independent misses that overlap. This is the same law that gives you the **latency × throughput = parallelism needed** rule for execution units, and for memory in A08.

### 5.4 Memory-level parallelism bound

Outstanding cache misses are limited by both the number of independent misses *inside the window* and by the **line-fill buffers** (L1 miss-handling resources). Effective miss throughput:

```
misses_per_ns ≈ min( independent_misses_in_window, fill_buffers ) / miss_latency_ns
```

Lab 2 recovers this relation experimentally.

---

## 6. Implementation: what varies and what does not

| Property | Stable across generations | Varies, so look it up per CPU |
|---|---|---|
| In-order retire, precise exceptions | yes | n/a |
| Register renaming | yes | physical register file sizes |
| Reorder window | exists | ROB size, scheduler size, LQ/SQ depth: they have grown substantially between generations ⚠ get numbers from vendor optimization manuals or Agner Fog per CPU, not from this lesson |
| Execution ports | exist | count, which ports host which units |
| Rename/retire width | exists | 4 to 8+ µops/cycle on recent big cores ⚠ verify per CPU |
| Branch recovery | needed | mechanism |

**Rule for the published lesson:** never state a ROB size or port map without a dated source for that exact microarchitecture. Reference sources for per-CPU numbers: Agner Fog's manuals (listed above), and the Intel® 64 and IA-32 Architectures Optimization Reference Manual (⚠ URL not retrieved; the vendor site reorganizes frequently, so look up the current revision).

---

## 7. Data flow: step-by-step trace

Loop body: `s = s + a[i]*3` with a single accumulator `s`.

1. Front end predicts the loop branch taken; µops for many future iterations enter the window.
2. Rename: each `imul`/`add` gets fresh physical registers. The loads of `a[i]` have no loop-carried dependency, so they issue early.
3. The `add` for iteration *i* needs the `add` result from iteration *i-1*. This is the **only loop-carried chain**, and it sets `T_dep` = latency of `add`.
4. The multiplies are off the critical path and execute ahead of time, so their latency is hidden.
5. Retirement proceeds in order at whatever rate the chain delivers.

Change `s` to four accumulators combined at the end: four independent chains, `T_dep` per element drops to `latency/4`, until a port or width bound takes over. [Established, and Lab 1 demonstrates it.]

---

## 8. Boundary conditions

- **Window full of useless work.** Wrong-path µops occupy ROB entries and may issue loads that pollute caches. Speculation is not free even when the squash is clean.
- **Resource-specific stalls.** A loop with many stores can fill the store queue long before the ROB; a loop with huge numbers of live values can exhaust physical registers. Same symptom (stall), different structure.
- **Serializing and ordering instructions.** Instructions like `lfence`, `cpuid`, and some fences restrict overlap. Their precise semantics differ and must be read from the vendor manual. [Impl ⚠]
- **Denormal and microcode-assist cases.** Some operands trigger slow microcode assists that block the pipeline. [Impl ⚠ cite a specific CPU manual before teaching]
- **SMT.** Two hardware threads share the window and ports; one thread's behaviour changes the other's effective window and port availability. Relevant again in A16 and E06.

---

## 9. Failure scenarios

1. **Hidden loop-carried dependency.** Floating-point reductions that a compiler may not reassociate (IEEE semantics) leave a latency-bound loop. Fix by manual multiple accumulators or opt-in flags that allow reassociation, with the numerical-result change documented.
2. **Pointer chasing.** Each load's address depends on the previous load. `T_dep` = memory latency per node and the window cannot help.
3. **Unpredictable branch on data.** Mispredictions flush the window and reset the lookahead you built.
4. **Store-forwarding failure.** A load that partially overlaps an in-flight store may not forward and has to wait for the store to commit. [Impl; rules vary per CPU ⚠]
5. **Memory-ordering machine clears.** A speculatively executed load whose cache line is invalidated by another core before retirement can force a flush on x86 to preserve its ordering rules. [Established in principle; counter names are Impl ⚠] Cross-link: A04, A05.
6. **Transient-execution security failures.** Instructions that execute but never retire can still leave cache-state changes. Spectre abuses exactly this. (Kocher et al., arXiv:1801.01203; CACM 63(7), 2020.) Deep dive in A02 and A16.

---

## 10. Diagnostic techniques

### 10.1 Without a PMU (works in any VM, and is what I executed)
Time micro-kernels that isolate a single variable: chain count, working-set size, branch predictability. This is how Agner Fog derives latency and throughput numbers (his tables are measured with his own test programs, per the *Instruction tables* introduction).

### 10.2 With a PMU (bare metal or a VM that exposes counters)
Use top-down analysis. It classifies each pipeline slot as **Frontend Bound, Bad Speculation, Retiring or Backend Bound**, then drills down (Yasin, ISPASS 2014, pp. 35–44, doi:10.1109/ISPASS.2014.6844459).

```bash
# Illustrative; event and metric names differ by perf version and CPU generation. ⚠
perf stat -e cycles,instructions ./prog                 # IPC
perf stat -M TopdownL1 ./prog                           # level-1 top-down, if supported
perf stat -e cycles,instructions,branches,branch-misses ./prog
```

How to read the result:

| L1 category | Dominant? | Next question |
|---|---|---|
| Retiring high, IPC near width | good, you are near the machine limit | reduce instruction count or vectorize (A10) |
| Bad Speculation high | mispredictions or machine clears | Lab 3, A02 |
| Frontend Bound high | fetch/decode starvation, µop-cache or i-cache misses | code layout, inlining |
| Backend Bound: Core | dependency chains or port pressure | Lab 1 |
| Backend Bound: Memory | cache/DRAM latency or bandwidth | Lab 2, A03, A08 |

**Warning, measured in this lesson's sandbox:** the lab VM exposed no PMU and no `perf`. A cloud VM may hide counters entirely, so top-down results are not reproducible everywhere. [Measured: environment limit]

---

## 11. Performance implications

- **Latency vs throughput** of an instruction are separate entries in Agner Fog's tables for this reason. Use *reciprocal throughput* when many independent instances exist, *latency* when they chain.
- **Parallelism required to saturate a unit** = latency × throughput (in instructions per cycle). Lab 1: latency ≈ 3 cycles, throughput 1 per cycle, so ≈3 independent chains saturate the multiplier.
- **Window size caps latency hiding.** Beyond the window, every miss is exposed.
- **Misprediction cost is not just refill depth.** Part of the loss is the *lookahead you discarded*; this is why the Lab 3 per-mispredict cost can exceed the quoted pipeline length. ⚠ treat this explanation as a model; quantify with a PMU before asserting it for a specific CPU.

---

## 12. Security implications

- Out-of-order and speculative execution leave **microarchitectural side effects** (cache state, predictor state, port contention) that survive squash. The Spectre paper's attacks "trick the processor into speculatively executing instruction sequences that should not have been executed under correct program execution" and leak the results through cache timing (arXiv:1801.01203).
- Mitigations cost performance because they deliberately constrain the speculation that the window depends on (e.g., serializing fences, retpolines, microcode changes). Mitigation specifics belong in A02/A16 and in the Linux B-collection; do not state them here without a specific kernel and CPU.
- SMT sharing of the window and ports is a side channel in its own right. [Established; detail deferred to A16]

---

## 13. Architectural trade-offs

| Design | Wins | Loses |
|---|---|---|
| Large OoO window | hides latency, high IPC on irregular code | area, power, scheduler timing complexity, bigger speculation attack surface |
| In-order, narrow, many-threaded core (GPU-style) | efficiency, throughput on parallel work | poor single-thread latency tolerance. Latency is hidden by *thread-level* parallelism (see F01) |
| Compiler/VLIW static scheduling | simple hardware | cannot see runtime latencies (cache misses) or aliasing |
| SMT | fills idle issue slots | shared-resource interference, side channels |
| Runahead / value prediction | extends effective window | complexity, security risk. Not the mainstream approach. ⚠ not covered in detail here |

The big idea to carry forward to GPUs in F01: *latency can be hidden by speculation within one thread (CPU), or by switching among many threads (GPU).* Both need independent work.

---

## 14. Practical investigation (labs)

Environment for the **[Measured]** results below: a KVM guest, 1 vCPU, kernel 6.18, reported model "Intel(R) Xeon(R) Processor @ 2.30GHz", gcc `-O1`/`-O2`. No PMU, no `perf`. The CPU clock is **not** known from inside the guest; where I convert nanoseconds to cycles I *infer* a frequency and say so. Results on your hardware will differ, and that difference is the lesson.

### Lab 1: Dependency chains, latency vs throughput **[Measured locally]**

Run `K` independent `imul` chains in the same loop; time per `imul`.

```c
// ilp.c: gcc -O1 -o ilp ilp.c
#include <stdio.h>
#include <stdint.h>
#include <time.h>
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
#define ITERS 200000000L
#define CHAIN(n) \
static double run##n(void){ \
  uint64_t a[8]={3,5,7,9,11,13,15,17}; double t0=now(); \
  for(long i=0;i<ITERS;i++){ \
    _Pragma("GCC unroll 8") for(int k=0;k<n;k++) \
      __asm__ volatile("imul %1,%0":"+r"(a[k]):"r"((uint64_t)3)); } \
  double t=now()-t0; uint64_t s=0; for(int k=0;k<8;k++) s+=a[k]; if(s==42) puts(""); return t;}
CHAIN(1) CHAIN(2) CHAIN(3) CHAIN(4) CHAIN(6) CHAIN(8)
int main(){
  double (*f[])(void)={run1,run2,run3,run4,run6,run8}; int n[]={1,2,3,4,6,8};
  printf("chains  ns/imul  imul/ns\n");
  for(int i=0;i<6;i++){ double t=f[i](); double tot=(double)ITERS*n[i];
    printf("%d  %.3f  %.2f\n",n[i],t/tot*1e9,tot/t/1e9);}
}
```

| Chains | ns per imul | imul per ns |
|---|---|---|
| 1 | 0.784 | 1.28 |
| 2 | 0.388 | 2.58 |
| 3 | 0.262 | 3.82 |
| 4 | 0.268 | 3.73 |
| 6 | 0.268 | 3.73 |
| 8 | 0.271 | 3.69 |

**Reading it.** One chain is limited by latency: 0.784 ns per `imul`. Throughput improves almost linearly to 3 chains, then flattens at ≈0.268 ns per `imul`. The ratio 0.784 / 0.268 ≈ 2.9, which fits an `imul` latency of **3 cycles** with a throughput of **1 per cycle**, a single multiply port. If throughput is 1 per cycle, the plateau implies a clock near **3.7 GHz (inferred, not read from hardware)**, higher than the 2.3 GHz label, consistent with turbo frequency in the host. ⚠ This agrees with commonly published `imul r64` figures for recent Intel cores (3-cycle latency, 1/cycle), but I did not check them against Agner Fog's tables for this unidentified CPU. Do that as part of the exercise.

### Lab 2: Memory-level parallelism **[Measured locally]**

`K` independent pointer chases advance in lockstep over one random cycle. All loads miss; only the *dependency structure* changes.

```c
// mlp.c: gcc -O2 -o mlp mlp.c ; ./mlp 512
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <time.h>
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
int main(int argc,char**argv){
  size_t mb=argc>1?atoi(argv[1]):256; size_t n=mb*1024*1024/sizeof(size_t);
  size_t *next=malloc(n*sizeof(size_t)), *perm=malloc(n*sizeof(size_t));
  for(size_t i=0;i<n;i++)perm[i]=i; srand(1);
  for(size_t i=n-1;i>0;i--){size_t j=((size_t)rand()*RAND_MAX+rand())%(i+1);
    size_t t=perm[i];perm[i]=perm[j];perm[j]=t;}
  for(size_t i=0;i<n;i++)next[perm[i]]=perm[(i+1)%n];   // single random cycle
  long steps=20000000;
  for(int K=1;K<=16;K*=2){
    size_t p[16]; for(int k=0;k<K;k++)p[k]=perm[(n/K)*k];
    double t0=now();
    for(long s=0;s<steps/K;s++) for(int k=0;k<K;k++) p[k]=next[p[k]];
    double t=now()-t0; size_t sum=0; for(int k=0;k<K;k++)sum+=p[k]; if(sum==1)puts("");
    printf("K=%d  %.1f ns/load\n",K,t/steps*1e9);
  }
}
```

| K | 16 MB array (ns/load) | 512 MB array (ns/load) |
|---|---|---|
| 1 | 67.1 | 171.7 |
| 2 | 31.7 | 103.4 |
| 4 | 16.0 | 53.9 |
| 8 | 8.2 | 27.5 |
| 16 | 4.4 | 14.6 |

**Reading it.** At K=1 each load waits for the previous one, so you see raw latency. Cost per load falls almost in proportion to K: at 512 MB, 171.7 / 14.6 ≈ 11.8× faster at K=16. That is real overlap of misses. **Caveats you must resolve yourself, since I could not isolate them in this VM:**

- The 16 MB case is 67 ns, far above an L2 hit. The VM reports a 504 MiB L3. **Correction (added after A03 Lab 1):** I originally wrote that this was "probably a hypervisor artifact". That was a guess and is probably wrong. The figure may well be the real socket-wide L3 (the guest's CPU reports family 6, model 173). What A03 Lab 1 measured is different: the *usable* L3 in this guest is far smaller than 504 MiB. Latency climbs to ~58 ns at 16 MB and to DRAM-class values (~150 ns) by 32 MB. Reported cache size is not usable cache size when the cache is shared with other tenants or partitioned by the host. Treat `lscpu` and sysfs cache sizes inside a VM as *topology hints*, not capacity guarantees. This is E06 material.
- With 4 KiB pages, a random 512 MB walk also misses the **TLB** on nearly every access, and inside a VM each page walk is two-dimensional (guest and host tables). **Update (A03 Lab 1):** I re-ran a pointer chase with huge pages. At 512 MB it cost ~189 ns vs ~238 ns with 4 KiB pages, so the TLB accounts for roughly 20% of the K=1 latency here and the rest is genuine memory latency. The 16 MB result was nearly identical with and without huge pages (57 vs 58 ns), so that one is a cache effect, not a TLB effect.
- The plateau (no sign of saturation by K=16) means I did **not** find the fill-buffer limit. Extend K to 32 and beyond on bare metal to find it.

### Lab 3: Misprediction cost **[Measured locally]**

Same instructions and loop count over a random and then a sorted byte array. `if (d[i] >= 128)` with an empty `asm` in the taken path prevents the compiler from converting the branch to a conditional move (confirmed: `objdump -d` showed zero `cmov`).

```c
// bp.c: gcc -O1 -o bp bp.c ; objdump -d bp | grep -c cmov   # must print 0
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <time.h>
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
#define N (1<<16)
static uint8_t d[N];
static double run(int reps){ uint64_t sum=0; double t0=now();
  for(int r=0;r<reps;r++) for(int i=0;i<N;i++){ if(d[i]>=128){ __asm__ volatile(""); sum+=d[i]; } }
  double t=now()-t0; if(sum==1)puts(""); return t/((double)reps*N)*1e9; }
static int cmp(const void*a,const void*b){return *(uint8_t*)a-*(uint8_t*)b;}
int main(){
  srand(7); for(int i=0;i<N;i++)d[i]=rand()&255;
  double rnd=run(20000); qsort(d,N,1,cmp); double srt=run(20000);
  printf("random %.3f  sorted %.3f  delta %.3f ns/iter\n",rnd,srt,rnd-srt);
}
```

**Result:** random 3.531 ns/iter, sorted 0.288 ns/iter, delta 3.243 ns/iter.

**Reading it.** A uniformly random byte compared to 128 is taken 50% of the time with no pattern, so a predictor cannot do better than about 50% misses on that branch. Dividing the delta by 0.5 gives ≈6.5 ns per mispredicted branch. At the inferred ~3.7 GHz that is ≈24 cycles. **Caveat:** this is an *upper bound on the cost attributable to misprediction in this loop*. It folds in the lost lookahead, and the 50% rate is an assumption, not a counter reading. Confirm with `branch-misses` on a machine with a PMU.

### Lab 4: Top-down on real hardware **[Requires bare-metal PMU. NOT executed]**

Run Labs 1 to 3 under `perf stat -M TopdownL1` and check that each lands in the category predicted by the table in §10.2: Lab 1 K=1 → Backend Bound (Core); Lab 2 K=1 → Backend Bound (Memory); Lab 3 random → Bad Speculation. **If the profile contradicts the prediction, the model in this lesson is incomplete. Investigate that.**

### Further exercises
- **[Conceptual]** Draw the dependency graph of a 4-accumulator dot product and compute `T_dep`, `T_port` for a core of your choice from Agner Fog's tables.
- **[Simulation]** Implement a toy out-of-order scheduler in Python (rename table, ROB, ports) and reproduce Lab 1's curve. Everything it outputs is **simulated**, never a hardware measurement.
- **[Local experiment]** Compile Case 1 as C with and without `-ffast-math` and diff the assembly, then measure.
- **[Production-like]** On a service profile showing low IPC, decide which bound applies before touching code.

---

## 15. Knowledge assessment

No answers inline. Pass criteria are in the metadata.

**Level 1: Explain**
1. Why can renaming remove WAR and WAW but not RAW dependencies?
2. Why must stores wait until retirement before reaching the cache?
3. What does the ROB guarantee that the scheduler alone does not?

**Level 2: Demonstrate**
4. Reproduce Lab 1 on your machine; extract latency and throughput from the table; check them against Agner Fog's tables for your CPU.
5. Modify Lab 2 to find the largest K that still improves; relate it to the fill-buffer count in the vendor manual.

**Level 3: Diagnose**
6. A loop has IPC 0.3 and L1-resident data. List three distinct causes and the measurement that separates each.
7. Lab 2's K=1 result at 16 MB is 67 ns. Design an experiment to separate cache-miss cost from TLB-miss cost.
8. After a kernel upgrade enabling a speculation mitigation, IPC drops 15% on the same binary. What does the top-down breakdown look like if the mitigation constrains speculation versus adds instructions?

**Level 4: Architect**
9. You own a hash table lookup hot path. Compare open addressing with chaining in terms of dependency chains and miss overlap, and design a batch-lookup interface that exposes MLP. Defend the added API complexity.
10. Argue for or against a core that doubles the ROB size but not the number of fill buffers, for a pointer-heavy database workload.

---

## 16. Further reading and references

| Source | Author / issuer | Version / date | Supports | URL |
|---|---|---|---|---|
| *The microarchitecture of Intel, AMD and VIA CPUs* | Agner Fog, Technical University of Denmark | updated 2024-05-28 | §4, §6, §8; ch. 2 (out-of-order execution), ch. 3 (branch prediction per CPU) | https://mail.agner.org/optimize/microarchitecture.pdf |
| *Instruction tables* | Agner Fog | the retrieved copy is dated 2016-01-09; the author's site lists later revisions (2025) | latency, throughput, µop breakdown; Lab 1 verification | https://www.agner.org/optimize/instruction_tables.pdf |
| *Software optimization resources* (index of the five manuals) | Agner Fog | site, retrieved Dec 2026 | entry point to current revisions | https://agner.org/optimize |
| "A Top-Down Method for Performance Analysis and Counters Architecture" | Ahmad Yasin, Intel, ISPASS 2014, pp. 35–44 | 2014 | §10.2 | doi:10.1109/ISPASS.2014.6844459; PDF mirror: https://rcs.uwaterloo.ca/~ali/cs854-f23/papers/topdown.pdf |
| "Spectre Attacks: Exploiting Speculative Execution" | Kocher et al. | arXiv 3 Jan 2018; CACM 63(7), July 2020 | §9.6, §12 | https://arxiv.org/abs/1801.01203 ; https://meltdownattack.com/spectre.pdf |
| *Computer Architecture: A Quantitative Approach* | Hennessy & Patterson | 6th ed., 2017 | ILP, Tomasulo, ROB (background) | ⚠ not retrieved |
| Tomasulo, "An Efficient Algorithm for Exploiting Multiple Arithmetic Units", IBM J. Res. Dev. | R. M. Tomasulo | 1967 | origin of renaming/reservation stations | ⚠ not retrieved; verify citation |
| *Intel® 64 and IA-32 Architectures Optimization Reference Manual* | Intel | check current revision | per-generation window sizes, ports, events | ⚠ not retrieved; find current URL on intel.com |

**Source-quality note.** The Yasin PDF link above is a university course mirror and not the publisher. The canonical record is the DOI. Replace the mirror link if you want an issuer-hosted copy.

---

## 17. Open items before this lesson is marked `status: reviewed`

1. Pull per-generation window, port and width numbers from a vendor manual or Agner's per-CPU chapters and add a dated table.
2. Verify the Tomasulo / Smith & Pleszkun citations and add URLs.
3. Verify the disambiguation-predictor generation claim (§4.5).
4. Run Lab 4 and the float-accumulator experiment on bare metal and add measured results.
5. Extend Lab 2 to find the fill-buffer plateau and rerun with huge pages.

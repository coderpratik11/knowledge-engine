---
id: architecture-branch-prediction-speculation
domain: architecture
subject: core-microarchitecture
module: control-flow-speculation
title: Branch Prediction, Speculation Cost and Spectre-Class Leaks
slug: branch-prediction-speculation-cost
status: available
difficulty: advanced
prerequisites:
  - architecture-out-of-order-execution
unlocks:
  - architecture-pmu-topdown-roofline
  - architecture-side-channels-confidential-computing
  - os-syscall-path-vdso-seccomp
  - virtualization-cpu-vmx-ept-vm-exits
related_topics:
  - architecture-out-of-order-execution
  - architecture-cache-organization
related_domains: [operating-systems, virtualization, security, performance-engineering]
labs:
  - a02-labA-history-capacity            # measured locally
  - a02-labB-branch-vs-branchless        # measured locally
  - a02-labC-indirect-targets            # measured locally
  - a02-labD-return-stack                # measured locally, INCONCLUSIVE (open investigation)
  - a02-labE-mitigation-inventory        # measured locally (sysfs)
  - a02-sim-predictor-toy                # simulated, not hardware
  - a02-labF-pmu-branch-misses           # requires bare-metal PMU, NOT executed
assessment_requirements:
  explain: "Describe how bimodal, gshare and TAGE differ, and what each can and cannot learn."
  demonstrate: "Reproduce Labs A and B, locate the predictability cliff and the branch/branchless crossover on your CPU."
  diagnose: "Given perf output with high branch-misses or a post-upgrade slowdown, decide between data-dependent branches, indirect-target thrash, BTB capacity and mitigation cost."
  architect: "Choose between branchy, branchless, sorted/partitioned and devirtualized designs for a hot path and defend it against Spectre-class constraints."
---

# Branch Prediction, Speculation Cost and Spectre-Class Leaks

> **Evidence labels** (same as A01)
> **[Established]** published, architecture-level fact. **[Impl]** differs by microarchitecture or kernel version. **[Measured]** produced by code in this lesson on the hardware stated. **[Simulated]** produced by a model, never hardware. **[Hypothetical]** constructed scenario. **⚠** not verified against a primary source in this pass.

## Assumed background

Everything in **A01** (ROB, renaming, retirement, the window). You should also know what an indirect call and a `ret` do at the ISA level. Linked background:

- Hennessy & Patterson, *Computer Architecture: A Quantitative Approach*, branch-prediction sections of the ILP chapter. ⚠ URL not retrieved.
- Agner Fog, *The microarchitecture of Intel, AMD and VIA CPUs*, chapter 3 "Branch prediction", which has one section per CPU family (e.g. "Branch prediction in Intel Haswell, Broadwell, Skylake, and other Lakes", "Branch prediction in AMD Zen" in the 2024-05-28 edition). https://mail.agner.org/optimize/microarchitecture.pdf

---

## 1. Problem statement: four symptoms, one mechanism

1. **Same instructions, 10× slower.** A filter loop over random data runs far slower than over sorted data (seen in A01 Lab 3). *How much slower, as a function of how unpredictable?* Lab B measures the full curve instead of two points.
2. **Dispatch cost scales with target entropy.** An interpreter, a virtual call or a state machine jumps through a table. When the target sequence is regular it costs about one nanosecond; when it is random it costs several times more. **[Measured]** Lab C: 1.3 ns constant vs 9.3 ns random over 8 targets.
3. **The mitigation tax.** After a kernel or microcode update that changes speculation behaviour, a syscall-heavy or VM-exit-heavy workload slows down with no code change. The cause is deliberate restriction of the branch predictors. See §6 and §12.
4. **The leak.** Code that is *correct under every architectural execution* leaks secrets because a mispredicted path touched memory it never should have. This is Spectre. [Established]

The mechanism is the same in all four. The front end must decide the next fetch address *before* the branch is executed. It guesses. The core runs ahead on the guess. When the guess is right the cost is zero; when wrong, the work is discarded (A01 §4.6) **but its microarchitectural side effects are not**.

---

## 2. Mental model

The branch predictor is a **set of caches that remember the past behaviour of control flow**, consulted at fetch time, one lookup per fetch block, in front of the instruction cache. It must answer four different questions:

| Question | Structure (generic names) | Wrong answer costs |
|---|---|---|
| Is there a branch in this fetch block, and where does it go if taken? | **BTB** (branch target buffer) | fetch bubble or redirect at decode |
| Conditional: taken or not? | **Direction predictor** (bimodal, gshare, TAGE-like) | full misprediction flush |
| Indirect jump/call: which target? | **Indirect predictor** (history-indexed target table) | full misprediction flush |
| `ret`: where to? | **Return stack buffer (RSB)** | full misprediction flush |

```mermaid
flowchart LR
  PC[Fetch PC] --> BTB[BTB: branch here? target?]
  PC --> DIR[Direction predictor<br/>uses global history + PC]
  PC --> IND[Indirect target predictor]
  PC --> RSB[Return stack buffer]
  BTB --> SEL[Next-PC select]
  DIR --> SEL
  IND --> SEL
  RSB --> SEL
  SEL --> IC[I-cache / µop cache fetch]
  IC --> DEC[Decode, rename, window - see A01]
  DEC -- branch executes --> RES{Matches prediction?}
  RES -- yes --> OK[retire]
  RES -- no --> FL[Flush younger µops,<br/>redirect fetch, update predictors]
  FL --> PC
```

Two properties of this model drive everything below:

- **Predictors learn from history, so they are only as good as the information that identifies the situation.** A branch whose outcome is a function of recent outcomes is predictable. A branch whose outcome is a fresh random bit is not, for any predictor, ever. (§5.3)
- **Predictor state is shared, persistent, and trainable by anyone who can run code on the core.** That is a performance property (cold-start and aliasing) and a security property (poisoning).

---

## 3. Fundamental principles

1. **Most branches are highly biased.** Loop back-edges and error checks go one way almost always; a trivial per-branch counter already captures most of them. [Established]
2. **Some branches correlate with *other* branches or with their own past.** `if (x) ... if (x && y)`, loop trip counts, repeating patterns. Capturing this needs *history*. [Established]
3. **Hardware cost grows with accuracy and latency.** Big predictors are slow to access, so designs use a fast simple predictor first and a slower accurate one that can *override* it a few cycles later. [Established design pattern; per-CPU details Impl ⚠]
4. **Aliasing is the branch-predictor analogue of cache conflict misses.** Different branches/histories map to the same entry and corrupt each other. Tags, hashing and large tables reduce it. [Established]
5. **Speculation depth is bounded by the window and by how long the branch takes to resolve.** A branch that depends on a slow load (a cache miss) gives wrong-path code a long time to run. This is why Spectre PoCs evict the data the branch condition depends on. [Established in principle; see §12.]

---

## 4. Internal mechanism

### 4.1 Bimodal predictor: one saturating counter per branch

A table of 2-bit saturating counters indexed by low PC bits (Smith, ISCA 1981, "A study of branch prediction strategies" ⚠ citation seen secondhand; URL not retrieved). States: strongly/weakly not-taken, weakly/strongly taken; the prediction is the high bit. Two consecutive surprises are needed to flip a strongly-biased branch, so a lone loop-exit mispredict does not flip the prediction for the next loop entry.

**Limit:** it sees only *bias*. A branch that alternates T,N,T,N is predicted wrong half the time or worse, even though it is perfectly regular. **[Simulated]**, §14 sim: bimodal on a period-2 pattern mispredicts 100%.

### 4.2 Two-level predictors: add history

Yeh and Patt's two-level adaptive predictors keep a **history register** (the last *h* outcomes) and use it to index a **pattern table** of counters. *Local* variants keep history per branch; *global* variants keep one history of all recent branches, which captures correlation *between* branches. (Yeh & Patt, ISCA 1992 pp. 124–134 and ISCA 1993 pp. 257–266. ⚠ Titles and page ranges taken from a secondhand patent citation; verify against the proceedings before publishing.)

### 4.3 gshare and combining predictors

McFarling (DEC WRL Technical Note TN-36, June 1993) observed that branch address and global history are often redundant, and that **XOR-ing them** to form the table index uses a fixed counter array better than concatenation ("gshare"). The same note introduces **combining (tournament) predictors**: run two predictors (e.g. bimodal and gshare) in parallel and use a third table, indexed per branch, to choose which to trust. Reason: sometimes history helps; sometimes it only adds noise and dilutes the table. https://www.ece.lsu.edu/tca/mcf.pdf (university-hosted copy; another copy at https://classes.cs.uchicago.edu/archive/2007/spring/22200-1/WRL-TN-36.pdf)

### 4.4 TAGE: several histories, use the longest that matches

TAGE (**TA**gged **GE**ometric history length; Seznec & Michaud, *Journal of Instruction-Level Parallelism* vol. 8, 2006, pp. 1–23) is the best-documented design that modern high-end predictors are *descended from or similar to*. ⚠ Vendors do not publish their predictor designs, so do **not** state that a given Intel/AMD/Apple core "is TAGE". Say "TAGE-like" and cite measurements (Agner Fog) where they exist.

Structure, as implemented in gem5's reference model (header: *"a PC-indexed bimodal predictor and N partially tagged tables, indexed with a hash of the PC and the global branch history. The different lengths of global branch history used to index the partially tagged tables grow geometrically"*):

- **T0**, a base bimodal predictor, always present.
- **T1…TM**, tagged tables, each indexed by a hash of PC with the *last L(i) bits* of global (and path) history, with L(i) following an approximately **geometric series**. (The earlier O-GEHL paper states the same series idea: Seznec, ISCA 2005, https://pages.cs.wisc.edu/~isca2005/papers/06B-03.PDF.)
- Each entry holds a **tag** (to reject aliases), a **prediction counter** and a **useful** counter.
- **Predict:** look up all tables in parallel; the **longest-history hit** is the *provider*; sometimes the next-longest (*alternate*) is used when the provider is newly allocated and low-confidence.
- **Update:** train the provider; on a misprediction, **allocate** an entry in a table with a longer history than the provider's, so the branch gets *more context* next time.

Why geometric lengths: most branches need only short history (cheap, small tables); a few need very long history; geometric spacing covers that range with few tables. Most storage ends up in short-history tables (stated in the O-GEHL paper).

**Descendants:** TAGE-SC-L adds a **loop predictor** (regular trip counts) and a **statistical corrector** (reverts TAGE when TAGE is statistically wrong in similar contexts). The CBP-2016 paper evaluates 8 KB and 64 KB budgets and describes configurations with a global history of about 1000 bits. https://jilp.org/cbp2016/paper/AndreSeznecLimited.pdf. **Perceptron** predictors (Jiménez & Lin, HPCA 2001 ⚠ not retrieved) are the other major family.

### 4.5 Targets: BTB, indirect predictor, RSB

- **BTB.** Maps a fetch-block address to "branch of kind K, target T". A BTB *miss* means the front end does not know a branch exists until decode, which costs a smaller bubble than a direction mispredict. BTBs are often hierarchical, with a small fast level and a bigger slower one. ⚠ Sizes and levels per CPU are in Agner Fog ch. 3 and vendor manuals; none are stated here.
- **Indirect predictor.** Same idea as TAGE, but the table output is a *target address*, indexed by PC and path/branch history (Seznec's ITTAGE: "A 64-kbytes ITTAGE indirect branch predictor", JWAC-2, 2011 ⚠ not retrieved).
- **Return stack buffer.** Each `call` pushes its return address on a small hardware stack; each `ret` pops it. Near-perfect for well-nested code, and it *wastes nothing on history*. It fails when call/ret nesting is unbalanced or exceeds capacity (underflow). What the core does on underflow differs by CPU. ⚠ I did not verify that for any CPU in this pass (see Lab D).

### 4.6 Overriding and decoupling

A big predictor cannot answer in one cycle. Common pattern: a fast predictor picks the next fetch address immediately; a slower, more accurate one checks a few cycles later and **overrides** if it disagrees, at the cost of a small bubble (course-lecture description: University of Michigan EECS 470 lecture notes, https://www.eecs.umich.edu/courses/eecs470/Lec/470L06W24.pdf. This is secondhand teaching material and not a design spec). Many cores also **decouple** the predictor from instruction fetch with a queue, so the predictor runs ahead and can prefetch instructions. [Impl ⚠]

### 4.7 Updating history under speculation

The global history register is updated *speculatively* at predict time (waiting for resolution would stall prediction), and must be **repaired** on a flush. Predictor tables are typically trained with resolved outcomes. Exact timing (at execute vs retire) is Impl ⚠ and is one reason that "wrong-path branches" can pollute or train predictor state.

---

## 5. Formal model

### 5.1 First-order cost

```
CPI_penalty = f_b × m × P_eff
```

`f_b` = fraction of instructions that are branches of the problem class, `m` = misprediction rate for them, `P_eff` = effective penalty in cycles. `P_eff` is **not** a constant pipeline depth. It is *refill latency plus the lookahead lost*, and grows when the branch condition resolves late (§11).

### 5.2 Branchy vs branchless break-even

Let `c_br` = cost of the branchy version with a perfectly predicted branch, `c_bl` = cost of the branchless version (it always does both computations plus a select), `m` = mispredict rate:

```
branchy wins  ⇔  c_br + m·P_eff  <  c_bl     ⇔     m  <  (c_bl − c_br) / P_eff
```

So the break-even misprediction rate is the *extra work* of branchlessness divided by the penalty. If extra work is tiny (a mask and an AND), break-even is a small percentage, as Lab B shows. If the skipped path is expensive or can fault (a division, a pointer dereference), `c_bl` is large and the branch should stay. Branchless also turns a *control* dependency into a *data* dependency (a `cmov` needs both inputs), which can lengthen the critical path (A01 §5.2).

### 5.3 The information limit

For a single branch, the best any predictor can do is bounded by the **conditional entropy of the outcome given everything the predictor can see**. For an i.i.d. random bit with P(taken)=p, the optimum is "always predict the majority", with miss rate `min(p, 1−p)`: 50% at p=0.5. No amount of hardware changes this. So *“how unpredictable is the data”* is a property of your data, not of the CPU. Practical cases: data-dependent comparisons on unsorted input, hash-bucket chain lengths, type tags on heterogeneous collections.

### 5.4 What history length can learn

A history predictor can learn a repeating pattern of period `P` only if enough distinct history contexts exist to tell positions apart, and its tables are large enough to hold them. For a *random* period-`P` pattern and an `h`-bit history, the expected number of position pairs whose `h`-bit contexts collide is about `P² / 2^(h+1)` (birthday argument). Each collision with differing next outcomes forces roughly one mispredict per period, so the steady-state miss fraction is on the order of `P / 2^(h+1)`, valid only while that is small (P ≪ 2^h). This is my own back-of-envelope estimate, not from a source. The toy simulator in §14 agrees to within a small factor: h=8, P=64 predicts 12.5% and simulates 12.5%; h=16, P=4,096 predicts 3.1% and simulates 2.6%. Real predictors use far longer tagged histories than the toy, so their limits sit at much larger `P`. Lab A locates that limit empirically.

### 5.5 Speculative leak condition (qualitative)

A Spectre-style leak needs all of: (1) attacker influence over the predictor state; (2) a *transient* instruction sequence that uses secret data to form an address; (3) a surviving microarchitectural footprint (cache state) the attacker can time. The **window length** is the time until the mispredicted branch resolves, bounded by the window (A01).

---

## 6. Implementation: what is stable and what varies

| Aspect | Stable | Varies (look it up per CPU/kernel) |
|---|---|---|
| Fetch-time prediction | yes | latency, overriding structure |
| BTB, indirect predictor, RSB exist | yes | sizes, indexing, whether RSB underflow falls back to another predictor ⚠ |
| History-based direction prediction | yes | exact algorithm, history length (vendors don't publish) |
| Predictor state shared across contexts | default | SMT sharing policy, flush-on-switch behaviour, hardware partitioning |
| Linux mitigations | the *concepts* below | which are active depends on CPU model, microcode and kernel version |

**Linux mitigation vocabulary** (from the kernel's *Spectre Side Channels* admin guide: https://docs.kernel.org/6.16/admin-guide/hw-vuln/spectre.html; the "next" tree copy is at https://kernel.org/doc/html/next/admin-guide/hw-vuln/spectre.html). Quoted ideas are paraphrased:

- **Spectre v1 (bounds-check bypass).** Mitigation is *in code*: kernel "nospec" accessors / `__user` pointer sanitization, and `swapgs` barriers. The guide stresses that v1 "is not only about user-controlled array bounds checks" and can affect any conditional check.
- **Spectre v2 (branch target injection).** *Retpoline* (return trampolines) replaces indirect branches with a construct that traps speculation. On CPUs with **enhanced IBRS** the guide says to use that instead because it is more efficient. **IBRS** is turned on before calling firmware. **IBPB** and **STIBP** restrict cross-context and cross-SMT-thread predictor influence.
- **RSB poisoning.** Mitigated by flushing/refilling the RSB on context switch or VM exit.
- **BHB / BHI.** The branch history buffer can be shared across privilege levels *even with enhanced IBRS*. Full mitigation uses a hardware control (`BHI_DIS_S`) or a BHB-clearing sequence.
- A process can opt out of indirect-branch speculation with `prctl()`.

---

## 7. Execution flow: lifecycle of one conditional branch

1. **Fetch.** Predictor is consulted with the fetch PC and the current speculative history. BTB hit supplies a target; the direction predictor chooses taken/not-taken; next fetch begins immediately.
2. **Allocate.** The branch µop enters the window with a record of what was predicted and enough state to repair history/rename state on mismatch.
3. **Run ahead.** Younger µops, from the *predicted* path, rename, issue and execute whenever their inputs are ready. Wrong-path loads can access the cache.
4. **Resolve.** The branch executes when its condition inputs are ready. Late inputs (a cache miss, a long dependency chain) mean a long speculation window.
5. **Match → nothing happens.** The predictor is trained with the confirmed outcome.
6. **Mismatch → recover.** Younger µops are squashed, rename state and history are repaired, fetch is redirected to the correct path, and predictors are updated (TAGE allocates a longer-history entry). Architectural state was never changed (A01 §4.4), but cache lines, TLB entries and predictor entries touched on the wrong path **remain**.

*Indirect call:* same flow, with the indirect predictor choosing a target. *Return:* the RSB pops its top entry.

---

## 8. Boundary conditions

- **Cold branches.** The first time a branch is seen, the BTB misses and no history exists. Static fallback rules are CPU-specific (Agner Fog documents them per family). ⚠
- **Capacity.** Large hot code footprints (big binaries, JIT code, interpreters with many handlers, hot paths spread over many functions) exceed BTB and predictor capacity. Symptom: branch misses that *scale with code footprint* and not with data entropy.
- **Learnable ≠ cheap.** Lab A shows predictors can memorize long repeated random patterns: a **benchmark that loops over the same random data many times under-reports misprediction cost** if the data period fits in predictor capacity. Always check that your test input is *larger than* the learnable period, or regenerate it. (A01 Lab 3's 65,536-element array sits above the cliff found here in Lab A, but not by a huge margin. Re-run it with fresh data if you rely on that figure.)
- **Context switches and SMT.** Predictor state is shared or flushed; either costs something. Flush on switch means cold predictors after each switch; sharing across SMT siblings creates interference and a side channel.
- **Virtualization.** VM entry/exit paths are mitigation-sensitive (RSB refill, IBPB); this is why exit-heavy workloads show mitigation cost first. Cross-link E01.
- **Taken-branch throughput.** A front end may deliver fewer µops per cycle across taken branches than within straight-line code; code layout (fall-through hot path) matters. ⚠ Per-CPU numbers: Agner Fog ch. 3.

---

## 9. Failure scenarios

1. **Unpredictable data-dependent branch.** Fixes, in rough order of preference: change the algorithm or data layout (partition, sort, bucket by type), then branchless arithmetic or SIMD masks (A10), then profile-guided optimization to let the compiler choose with real data. Do not rely on `__builtin_expect` to change hardware prediction; it mainly influences code layout. ⚠ verify against your compiler's docs.
2. **High-entropy indirect dispatch.** Interpreter loops, virtual calls over heterogeneous collections, protocol parsers dispatching on a type byte. Lab C: 8 random targets cost 7× a constant target. Fixes: group work by type, devirtualize, replicate the dispatch site so each handler ends with its own indirect jump and has its own history context ("threaded code"). ⚠ The replicate-dispatch benefit is architecture-dependent, so measure.
3. **Predictor capacity thrash.** Large flat code, mega-functions and JIT churn. Diagnose with branch-miss counters that rise with footprint, then restructure for locality of hot paths.
4. **Mitigation cost after an update.** Indirect-call-heavy kernel paths with retpoline; syscall/VM-exit-heavy workloads; cross-process switching with conditional IBPB. Diagnose by comparing `perf stat` before and after, and by reading mitigation state (Lab E). Cross-link B02, E01.
5. **Transient-execution leaks.** Spectre v1/v2, RSB and BHB variants. Diagnose exposure with the kernel's sysfs files; reduce it with the mitigations above, and with architecture choices that keep secrets out of shared predictors' reach (A16).
6. **Misattributed regression.** A "branch" regression that is actually a front-end or cache problem (BTB miss vs direction miss vs i-cache miss). Use top-down (A01 §10.2) to separate *Bad Speculation* from *Frontend Bound* before touching code.

---

## 10. Diagnostic techniques

### 10.1 Without a PMU
- Time micro-kernels that vary **one** variable: pattern period (Lab A), bias (Lab B), number of targets (Lab C).
- **Check the compiler did not remove your branch.** For Labs B/C I verified with `objdump -d | grep cmov` that no conditional-move was emitted inside the timed loop. (The one `cmov` in the binary was in `main`'s threshold arithmetic.) Many "branch" benchmarks accidentally measure `cmov`.

### 10.2 With a PMU (bare metal or a VM that passes counters through)
```bash
# Illustrative. Event names differ by CPU and perf version. ⚠
perf stat -e branches,branch-misses ./prog          # overall rate
perf stat -M TopdownL1 ./prog                       # Bad Speculation share
perf record -e branch-misses:pp ./prog && perf report   # which branches miss
perf annotate --stdio                               # per-instruction view
```
How to read it: *branch-misses / branches* gives `m`; multiply by `f_b` and an estimated `P_eff` to check against `CPI_penalty` in §5.1. If **Bad Speculation** is small but runtime is bad, the problem is not direction prediction.

### 10.3 Mitigation state (works in a VM)
```bash
for f in /sys/devices/system/cpu/vulnerabilities/*; do echo "$(basename $f): $(cat $f)"; done
cat /proc/cmdline        # look for mitigations=...
```
The kernel's `mitigations=` boot parameter selects policy (`auto`, `off`, …). ⚠ I did not retrieve the parameter documentation. Use `off` **only on an isolated test machine** to measure mitigation cost, never in production.

---

## 11. Performance implications

- **Effective penalty varies.** Lab B implies roughly 7.5 to 11 ns per ideal-case miss in this VM, and Lab C implies about 9 ns per indirect miss (derivations in §14). Penalty is larger when the branch operand arrives late and when many wrong-path µops were already in flight.
- **Penalty sets the branch/branchless break-even** (§5.2). In Lab B the branchless version stays flat at ≈0.4 ns/iter and the branchy version crosses over at only a few percent unpredictability.
- **Predictability is data-dependent, so performance is data-dependent.** The same binary can differ by an order of magnitude between inputs. Benchmark with realistic data distributions, not only random ones. Cross-link H04.
- **Mitigations convert predictor capability into cost.** The kernel guide says enhanced IBRS is more efficient than retpoline, a hardware feature replacing a software construct; the saving depends on how often the process executes indirect branches in kernel mode.

---

## 12. Security implications

| Variant | What is abused | Typical boundary crossed | Mitigation family (see §6) |
|---|---|---|---|
| Spectre v1: bounds-check bypass | Conditional-branch direction predictor mistrained so a checked access executes transiently | user→kernel (syscall args), process→itself (sandboxes, JS engines) | code-level barriers/sanitization; not hardware flush |
| Spectre v2: branch target injection | BTB/indirect predictor poisoned so a victim's indirect branch jumps to a gadget | user→kernel, process→process, VM→host, SMT sibling | retpoline, (e)IBRS, IBPB, STIBP |
| RSB poisoning | Return predictions consumed from an attacker-built stack | cross-context | RSB fill/flush on switch and VM exit |
| BHI | History buffer shared across privilege levels | user→kernel even with eIBRS | `BHI_DIS_S` or BHB-clearing sequence |

- **Original attack description:** Kocher et al., "Spectre Attacks: Exploiting Speculative Execution", arXiv:1801.01203 (3 Jan 2018); CACM 63(7), July 2020. The attacks work by *inducing a victim to speculatively perform operations that would not occur during correct program execution* and leaking the result through a microarchitectural covert channel (cache timing). https://arxiv.org/abs/1801.01203
- **SMT sibling threads** can influence each other's BTB and observe each other's L1 (kernel guide). Cross-link A16, E16.
- **Threat-model discipline:** Spectre v1 needs a way to pass attacker-controlled values to victim code (the kernel guide mentions RPC-style data-passing relationships), which bounds practical exposure. Do not call it "remote" or "exploitable everywhere" without describing the data path.
- **Do not teach exploit code in this collection.** The goal is to understand *why* the mitigations exist and what they cost.

---

## 13. Architectural trade-offs

| Choice | Gains | Costs |
|---|---|---|
| Bigger / more complex predictor | fewer flushes | area, power, slower lookup (→ overriding structure), larger side-channel surface |
| Longer history | captures long correlation | more aliasing / slower training unless tagged (TAGE) |
| Flush predictors on every context switch | closes cross-context channels | cold start after each switch |
| Hardware mitigation (eIBRS) vs software (retpoline) | lower overhead | CPU-generation dependence; BHI shows hardware modes can still leave gaps |
| Predication / conditional moves | no misprediction | executes both sides, longer dependency chain, no help when work is expensive or can fault |
| GPU-style in-order, wide SIMT | no speculation, no Spectre-class predictor attacks on that path | divergence cost instead (see F01) |
| Static scheduling / profile-guided layout | shifts the burden to the compiler | needs representative profiles |

---

## 14. Practical investigation (labs)

**Environment for all [Measured] results:** KVM guest, 1 vCPU, kernel 6.18, model string "Intel(R) Xeon(R) Processor @ 2.30GHz", gcc -O1, no PMU, no `perf`. Clock frequency is not known from inside the guest. Where I convert ns to cycles I use **≈3.7 GHz, inferred in A01 Lab 1, not read from hardware**. Timing noise in this VM is roughly ±0.1 ns/iter at the small values; a repeat of Lab B moved branchless readings between 0.36 and 0.59 ns without changing the shape. Treat everything below as demonstrating *shape*, not as precise constants.

Shared header used by all labs:
```c
// common.h
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <time.h>
static inline double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
```

### Lab A: Predictor history capacity **[Measured locally]**
A random bit pattern of period `P` repeats across a 1 MiB array; one data-dependent branch per element.

```c
// labA.c: gcc -O1 -o labA labA.c
#include "common.h"
#define N (1<<20)
static uint8_t d[N];
static double run(int reps){uint64_t s=0;double t0=now();
 for(int r=0;r<reps;r++)for(int i=0;i<N;i++){ if(d[i]){__asm__ volatile("");s+=1;} }
 if(s==1)puts("");return (now()-t0)/((double)reps*N)*1e9;}
int main(){
 srand(3); static uint8_t base[1<<20]; for(int i=0;i<N;i++)base[i]=rand()&1;
 printf("period  ns/iter\n");
 for(int P=2;P<=N;P*=4){ for(int i=0;i<N;i++)d[i]=base[i%P]; run(2);
   printf("%d  %.3f\n",P,run(40)); }
 for(int i=0;i<N;i++)d[i]=base[i]; printf("random  %.3f\n",run(40));
}
```

| Period P | ns/iter |
|---|---|
| 2 | 0.325 |
| 8 | 0.323 |
| 32 | 0.529 |
| 128 | 0.571 |
| 512 | 0.627 |
| 2,048 | 0.671 |
| 8,192 | 0.837 |
| 32,768 | 4.994 |
| 131,072 | 5.337 |
| 524,288 | 4.346 |
| fully random (1,048,576) | 4.273 |

**Reading it.** Up to P=8,192 the cost stays within about 0.5 ns of the floor: a *random* pattern is being predicted well because it **repeats**. Between 8,192 and 32,768 the cost jumps to the random-data level. The CPU's predictor is memorizing thousands of outcomes, which is far beyond what the toy simulator's short history can do, consistent with long-history tagged predictors (§4.4). **Caveats:** (1) the cliff location reflects *joint* table capacity, tag/history hashing and the second branch in the loop; timing alone cannot separate them; (2) the 32,768 reading exceeding the fully-random reading is unexplained and probably noise or partial learning ⚠; (3) this is a VM on an unidentified host CPU, and the cliff is **not** a portable constant.

### Lab B: Branch vs branchless as bias changes **[Measured locally]**
Independent random bytes; condition `d[i] < t`, so P(taken)=t/256. Branchy version has an empty `asm` in the taken path (no `cmov`); branchless version computes a mask arithmetic.

```c
// labB.c: gcc -O1 -fno-tree-vectorize -o labB labB.c ; check: objdump -d labB | grep cmov
#include "common.h"
#define N (1<<16)
static uint8_t d[N];
static double branchy(int reps,uint8_t t){uint64_t s=0;double t0=now();
 for(int r=0;r<reps;r++)for(int i=0;i<N;i++){ if(d[i]<t){__asm__ volatile("");s+=d[i];} }
 if(s==1)puts("");return (now()-t0)/((double)reps*N)*1e9;}
static double branchless(int reps,uint8_t t){uint64_t s=0;double t0=now();
 for(int r=0;r<reps;r++)for(int i=0;i<N;i++){ uint64_t m=-(uint64_t)(d[i]<t); s+=d[i]&m; }
 if(s==1)puts("");return (now()-t0)/((double)reps*N)*1e9;}
int main(){
 srand(11); for(int i=0;i<N;i++)d[i]=rand()&255;
 int ps[]={0,1,5,10,25,50,75,90,99,100};
 printf("p%%  branchy  branchless\n");
 for(int k=0;k<10;k++){ int t=ps[k]*256/100; if(ps[k]==100)t=255;
   printf("%d  %.3f  %.3f\n",ps[k],branchy(5000,t),branchless(5000,t)); }
}
```

| P(taken) | branchy ns | branchless ns | ideal miss rate `min(p,1−p)` |
|---|---|---|---|
| 0% | 0.359 | 0.421 | 0 |
| 1% | 0.402 | 0.386 | 1% |
| 5% | 0.893 | 0.379 | 5% |
| 10% | 1.453 | 0.389 | 10% |
| 25% | 2.918 | 0.610 | 25% |
| 50% | 4.094 | 0.391 | 50% |
| 75% | 2.697 | 0.373 | 25% |
| 90% | 1.509 | 0.388 | 10% |
| 99% | 0.656 | 0.376 | 1% |
| ~100% (t=255) | 0.430 | 0.432 | ≈0% |

(The 0.610 branchless reading at 25% was noise; a repeat run gave 0.36 there.)

**Reading it.**
- The branchy curve is **symmetric** around 50% and peaks at 4.09 ns, as the information limit (§5.3) predicts: only the bias matters because the bits are independent.
- **Break-even is about 1%** unpredictability here, because the branchless version's extra work is tiny. At 5% the branchy loop is already 2.4× slower.
- Dividing the extra time by the *ideal* miss rate gives an effective cost per miss of about 10.7 ns at 5%, 10.9 at 10%, 10.2 at 25%, and **7.5 at 50%**. If the predictor missed *exactly* at the ideal rate the number would be constant. That it is not suggests real predictors miss **more than the ideal rate at moderate bias** (they chase noise) and approach it at 50%. This is my inference; confirm with a PMU `branch-misses` count (Lab F). It also explains why A01's "≈6.5 ns per mispredict" (which assumed exactly 50%) is a lower-end figure.

### Lab C: Indirect-branch targets **[Measured locally]**
Indirect call through a table of 8 `noinline` functions; the index sequence is constant, cyclic, or random.

```c
// labC.c: gcc -O1 -o labC labC.c
#include "common.h"
#define N (1<<16)
typedef uint64_t (*fn)(uint64_t);
#define F(k) __attribute__((noinline)) static uint64_t f##k(uint64_t x){__asm__ volatile("");return x+k;}
F(0)F(1)F(2)F(3)F(4)F(5)F(6)F(7)
static fn tab[8]={f0,f1,f2,f3,f4,f5,f6,f7};
static uint8_t seq[N];
static double run(int reps){uint64_t s=0;double t0=now();
 for(int r=0;r<reps;r++)for(int i=0;i<N;i++) s=tab[seq[i]](s);
 if(s==1)puts("");return (now()-t0)/((double)reps*N)*1e9;}
int main(){ srand(5);
 for(int i=0;i<N;i++)seq[i]=0;         printf("constant        : %.3f\n",run(3000));
 for(int i=0;i<N;i++)seq[i]=i&7;       printf("cyclic 0..7     : %.3f\n",run(3000));
 for(int i=0;i<N;i++)seq[i]=rand()&7;  printf("random, 8 tgts  : %.3f\n",run(3000));
 for(int i=0;i<N;i++)seq[i]=rand()&1;  printf("random, 2 tgts  : %.3f\n",run(3000));
}
```

| Target sequence | ns per call |
|---|---|
| constant | 1.309 |
| cyclic 0..7 | 1.828 |
| random, 8 targets | 9.314 |
| random, 2 targets | 5.605 |

**Reading it.** A regular sequence is cheap even with 8 targets (the indirect predictor uses history). Random choice among 8 targets misses about 7/8 of the time at best; (9.31−1.31)/0.875 ≈ **9.1 ns per miss**. Among 2 targets, (5.61−1.31)/0.5 ≈ **8.6 ns per miss**. These exceed Lab B's per-miss estimates; a plausible, *untested* explanation is that the indirect target depends on a load, so it resolves later and the wrong path runs longer ⚠. Note the sequence period is 65,536, above Lab A's cliff.

### Lab D: Return-stack depth **[Measured locally. INCONCLUSIVE, an open investigation]**
Goal: show a cost step once recursion depth exceeds the RSB capacity. I tried three designs and **none produced a clean step**:

| Design | Result (ns per call/return pair) | Why it likely failed |
|---|---|---|
| v1: plain recursion, depth 2 to 1024 | flat, 1.5 to 2.4 | all inner returns go to the *same* address, so any fallback predictor guesses right |
| v2: two distinct call sites chosen by a fixed random path | flat, 1.8 to 2.6, depth 2 to 256 | the identical path repeats every iteration, and long-history predictors can *learn* it (Lab A) |
| v3: fresh random path every repetition, generation cost subtracted | rose smoothly 7.2 (depth 4) → ~10 (depth 256), no step near 16 or 32 | cost is dominated by the 50% mispredicted path-selection branch; the underlying RSB effect, if present, is hidden in it |

**What this teaches.** (1) A micro-benchmark can be *defeated by the predictor you are testing*, so test inputs must not be learnable. (2) Absence of a step in a VM is **not evidence** the RSB is large or that underflow is harmless. (3) The correct instrument is a **PMU return-misprediction counter** on bare metal (event names vary per CPU ⚠). A fallback-predictor hypothesis for RSB underflow on some Intel parts is plausible from the public Retbleed work, but **I did not verify it here** ⚠. Treat designing a conclusive RSB-depth experiment as an exercise.

### Lab E: Mitigation inventory **[Measured locally, via sysfs]**
```bash
for f in /sys/devices/system/cpu/vulnerabilities/*; do echo "$(basename $f): $(cat $f)"; done
```
Selected output from the lab VM (kernel 6.18):

```
spectre_v1: Mitigation: usercopy/swapgs barriers and __user pointer sanitization
spectre_v2: Mitigation: Enhanced / Automatic IBRS; IBPB: conditional; PBRSB-eIBRS: SW sequence; BHI: Vulnerable
spec_store_bypass: Mitigation: Speculative Store Bypass disabled via prctl
retbleed: Not affected
meltdown: Not affected
cmdline: mitigations=auto,no_guest_host,no_guest_guest ...
```

**Reading it, mapped to §6.** v1's mitigation is code-level (barriers and pointer sanitization) as described in the kernel guide. v2 uses **enhanced IBRS** instead of retpoline; IBPB is conditional (applied selectively on context switch), so cross-process switches do not always pay the flush cost. **`BHI: Vulnerable` in this guest** is a concrete instance of §12's BHI row: a guest can report this when the host, hypervisor or CPU does not expose or enable the control. Whether the underlying host CPU is mitigated cannot be determined from inside the guest. ⚠ The mapping of this output to a specific CPU generation is inference only. **Exercise:** run it on your CloudStack/KVM hosts and guests and compare host vs guest; the differences are exactly the E-collection topic of what the hypervisor exposes.

### Simulation: toy predictors **[Simulated, not hardware]**
A single static branch repeats a random pattern of period `P`; steady-state miss rates after warm-up. Bimodal = one 2-bit counter. gshare(h) indexes a 2^16-entry counter table by the last `h` outcomes (the branch address is constant, so XOR with it adds nothing).

```python
# sim.py (core idea)
class Bimodal:
    def __init__(s): s.c=2
    def predict(s): return s.c>=2
    def update(s,o): s.c=min(3,s.c+1) if o else max(0,s.c-1)
class Gshare:
    def __init__(s,h,bits=16): s.t=[2]*(1<<bits); s.m=(1<<bits)-1; s.g=0; s.hm=(1<<h)-1
    def idx(s): return (s.g&s.hm)&s.m
    def predict(s): return s.t[s.idx()]>=2
    def update(s,o):
        i=s.idx(); s.t[i]=min(3,s.t[i]+1) if o else max(0,s.t[i]-1); s.g=((s.g<<1)|o)&s.hm
```

| Period | bimodal | gshare h=8 | gshare h=16 |
|---|---|---|---|
| 2 | 100.0% | 0.0% | 0.0% |
| 4 | 25.0% | 0.0% | 0.0% |
| 8 | 25.0% | 0.0% | 0.0% |
| 16 | 62.5% | 0.0% | 0.0% |
| 64 | 48.4% | 12.5% | 0.0% |
| 256 | 51.2% | 24.2% | 0.0% |
| 1,024 | 50.2% | 37.2% | 0.3% |
| 4,096 | 50.3% | 49.7% | 2.6% |
| 16,384 | 50.4% | 49.9% | 8.3% |

**Reading it.** Bimodal is useless on any non-biased pattern, including the perfectly regular period-2 case (100% wrong: it is anti-correlated, which is worse than a coin flip). gshare learns until history contexts start to collide: for h=16 and P=4,096 the §5.4 estimate `P/2^(h+1)` gives about 3.1%, and the simulation shows 2.6%. The estimate overshoots once it stops being small (h=8, P=256 predicts 50%, simulates 24%), as §5.4 warns. This is *the mechanism* Lab A's hardware curve is exercising, with the hardware's limit sitting at much larger `P` than h=16 gshare. **The simulation says nothing about which algorithm your CPU uses.**

### Lab F: PMU branch accounting **[Requires bare-metal PMU. NOT executed]**
On a machine with counters: run Labs A, B, C under `perf stat -e branches,branch-misses`. Predictions to verify: Lab B miss rate tracks `min(p,1−p)` (slightly above in the middle), Lab A flips from near-zero to ~50% across the cliff, Lab C 8-random ≈ 87% indirect misses. If counters disagree with these, **the model in this lesson is wrong or incomplete.** Investigate.

### Further exercises
- **[Conceptual]** For `if (x[i] > 0 && y[i] > 0)`, derive when short-circuit evaluation (two branches) beats a single combined condition, in terms of correlation between `x` and `y`.
- **[Simulation]** Extend `sim.py` with a tournament predictor (bimodal + gshare + chooser) and a TAGE-lite with 3 tagged tables; reproduce Lab A's shape and say what each adds.
- **[Local experiment]** Compile Lab B with `-O2`/`-O3` and inspect the assembly. Which loops did the compiler vectorize or if-convert, and what happens to the curve?
- **[Production-like]** Take a perf profile of a service that regressed after a kernel update, and decide from top-down plus sysfs whether the cause is mitigation cost or code behaviour.
- **[Architecture assignment]** Design a batched dispatch loop for a bytecode VM that groups instructions by opcode to reduce indirect-branch entropy. State the cost in added complexity and latency.

---

## 15. Knowledge assessment

No answers inline.

**Level 1: Explain**
1. Why does a bimodal predictor fail on a strictly alternating branch while gshare does not?
2. What problem do tagged tables solve in TAGE, and why geometric history lengths?
3. Why can a *correct* program leak data through a mispredicted branch? Name the three conditions (§5.5).
4. Why is `P_eff` not equal to pipeline depth?

**Level 2: Demonstrate**
5. Reproduce Lab A on your hardware and locate the cliff. Then regenerate the data each pass and show the cliff disappears.
6. Reproduce Lab B; find your break-even point; explain any asymmetry from 50%.
7. Read your system's `/sys/devices/system/cpu/vulnerabilities/*` and explain each line in terms of §6.

**Level 3: Diagnose**
8. A service's IPC drops 12% after a kernel upgrade; `branch-misses` are unchanged. What evidence distinguishes mitigation cost from a code change? (Hint: what *kind* of instructions change?)
9. A JIT-compiled workload shows branch misses growing with the number of loaded modules and not with input size. Which structure is saturating, and how would you confirm?
10. Lab C's random 2-target case costs 5.6 ns, but a 50% direction mispredict in Lab B costs 4.1 ns. Propose two hypotheses and an experiment to separate them.
11. Why might Lab D fail to show an RSB cliff in a VM even if the hardware has one?

**Level 4: Architect**
12. You maintain a packet-classification hot loop with a 3% unpredictable branch and an expensive skipped path. Choose branchy, branchless, or batched, and defend it using §5.2 with numbers you would measure.
13. A multi-tenant host runs untrusted workloads on SMT siblings. Compare disabling SMT, core scheduling, and relying on STIBP/IBPB in terms of performance and residual risk. State what you would measure.
14. Justify, for a VM-exit-heavy workload, whether to accept `BHI: Vulnerable` in the guests. Include the threat model and what the host controls.

---

## 16. Further reading and references

| Source | Author / issuer | Version / date | Supports | URL |
|---|---|---|---|---|
| *The microarchitecture of Intel, AMD and VIA CPUs* ch. 3 | Agner Fog | updated 2024-05-28 | per-CPU branch prediction behaviour | https://mail.agner.org/optimize/microarchitecture.pdf |
| "Combining Branch Predictors", WRL TN-36 | Scott McFarling, DEC Western Research Lab | June 1993 | §4.3 gshare, tournament | https://www.ece.lsu.edu/tca/mcf.pdf ; https://classes.cs.uchicago.edu/archive/2007/spring/22200-1/WRL-TN-36.pdf |
| "A case for (partially) tagged geometric history length branch prediction", J. Instruction-Level Parallelism 8, pp. 1–23 | A. Seznec, P. Michaud | 2006 | §4.4 TAGE | citation confirmed via Crossref index; ⚠ direct PDF URL not retrieved |
| "Analysis of the O-GEometric History Length branch predictor" | A. Seznec | ISCA 2005 | geometric history lengths | https://pages.cs.wisc.edu/~isca2005/papers/06B-03.PDF |
| "TAGE-SC-L Branch Predictors Again" | A. Seznec | CBP-5, 2016 | TAGE + loop predictor + statistical corrector | https://jilp.org/cbp2016/paper/AndreSeznecLimited.pdf |
| gem5 TAGE predictor header (`src/cpu/pred/tage.hh`) | gem5 project | an old commit; check the current tree | implementation-level reading | https://gem5.googlesource.com/public/gem5/+/00ea41368d9364664ab6c9fc1e7a74bdffd8d41a/src/cpu/pred/tage.hh |
| "Spectre Attacks: Exploiting Speculative Execution" | Kocher et al. | arXiv 3 Jan 2018; CACM 63(7), Jul 2020 | §12 | https://arxiv.org/abs/1801.01203 |
| "Spectre Side Channels" (kernel admin guide) | Linux kernel documentation | pinned copy for 6.16; the sandbox ran 6.18 | §6, §12 | https://docs.kernel.org/6.16/admin-guide/hw-vuln/spectre.html |
| Branch-prediction lecture slides | Univ. of Michigan EECS 470 | W24 | overriding predictors (teaching material only) | https://www.eecs.umich.edu/courses/eecs470/Lec/470L06W24.pdf |
| Yeh & Patt, two-level adaptive predictors | T.-Y. Yeh, Y. Patt | ISCA 1992 / 1993 | §4.2 | ⚠ not retrieved; citation taken from a secondhand source |
| Smith, "A study of branch prediction strategies" | J. E. Smith | ISCA 1981 | §4.1 | ⚠ not retrieved |
| ITTAGE: "A 64-kbytes ITTAGE indirect branch predictor" | A. Seznec | JWAC-2, 2011 | §4.5 | ⚠ not retrieved |
| "Dynamic branch prediction with perceptrons" | Jiménez & Lin | HPCA-7, 2001 | perceptron family | ⚠ not retrieved |
| Retbleed work on return-instruction speculation | (Wikner & Razavi, ETH) ⚠ author attribution from memory | 2022 | Lab D discussion | ⚠ not retrieved; verify before citing |

**Source-quality notes.** The McFarling and Michigan links are university or course hosts, not the original publisher. For TAGE the canonical record is the JILP paper; I could confirm the citation but not a stable PDF link.

---

## 17. Open items before `status: reviewed`

1. Run Lab F and a conclusive RSB-depth experiment on bare metal with a PMU; replace Lab D's "inconclusive" status.
2. Retrieve and verify Yeh & Patt, Smith, ITTAGE, perceptron and Retbleed sources; add stable URLs.
3. Add a dated, per-CPU table of BTB/predictor characteristics from Agner Fog ch. 3 for at least one Intel and one AMD generation.
4. Find the kernel `mitigations=` parameter documentation and cite it.
5. Re-run Labs A and B on non-virtualized hardware and report the cliff and break-even there.
6. Re-run A01 Lab 3 with regenerated data to confirm §8's caveat.

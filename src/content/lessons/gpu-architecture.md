## Learning objectives

Describe the major conceptual components of a modern GPU, explain the relationship between thread execution and hardware scheduling, and identify why memory access and occupancy matter to performance.

## A GPU is a hierarchy, not one giant arithmetic unit

A modern GPU contains multiple processing clusters and execution units. NVIDIA terminology commonly refers to a **Streaming Multiprocessor (SM)**. Other vendors use different names and architectures. An SM hosts execution resources, register files, load/store units, scheduling logic, and shared-memory resources. Many thread groups can be resident or scheduled over time.

Do not treat one vendor's terminology as a universal architecture. The concepts of parallel execution, groups of threads, local storage, and global memory are broadly useful, but exact execution widths, cache structures, schedulers, and instruction behaviour differ.

## SIMT and groups of threads

NVIDIA CUDA uses a Single Instruction, Multiple Threads (SIMT) programming model. A programmer launches many threads, usually organized into blocks. Threads in a block can cooperate through shared memory and synchronization. Hardware executes groups of threads called warps on NVIDIA GPUs; the common warp width for many NVIDIA architectures is 32, but always check the architecture documentation rather than hard-code assumptions into a general explanation.

When threads in a warp take different branches, execution may be serialized across paths under divergence, reducing effective throughput. The exact effects depend on architecture and compiler transformations.

## Memory hierarchy

A GPU includes several memory spaces:

- Registers: per-thread, very low latency, limited capacity.
- Shared memory: software-managed storage shared by threads in a block on supported architectures.
- Caches: hardware-managed levels that reduce trips to device memory.
- Global memory: large device memory with much higher latency than registers or shared memory.

High performance often requires coalesced global-memory access, appropriate data reuse, and enough active work to hide latency. A kernel can be limited by memory bandwidth even when arithmetic units are not fully utilized.

## Occupancy

Occupancy commonly describes the ratio of active warps to the maximum supported active warps on a multiprocessor. It depends on resources such as registers, shared memory, block size, and hardware limits. Higher occupancy can help hide latency, but maximizing occupancy is not the same as maximizing performance. A kernel with more registers per thread may reduce occupancy while performing fewer memory operations and completing faster.

## Execution and scheduling

The host launches a kernel. The runtime and driver manage work submission. Blocks are assigned to available multiprocessors, and warps are selected for execution as resources become available. A block generally remains associated with a multiprocessor while it executes. The programmer should reason about dependencies and synchronization at the supported scopes.

## Engineering connection

GPU infrastructure scheduling is more involved than assigning a device identifier. Workloads differ in compute demand, memory demand, register use, shared memory, transfer rates, and concurrency support. Two workloads that each report modest average utilization can still contend for the same memory or execution resources.

## Knowledge check

1. What is a Streaming Multiprocessor conceptually?
2. What is the difference between a CUDA block and a hardware warp?
3. Why can branch divergence reduce throughput?
4. Why is higher occupancy not always equivalent to higher performance?
5. What kinds of evidence indicate a memory-bound kernel?

## Practical investigation

Use `nvidia-smi` to inspect the device and, when available, NVIDIA's profiling tools to inspect a small CUDA workload. A profile should distinguish kernel execution time, memory transfer time, occupancy/resource usage, and memory throughput. Do not infer SM occupancy from the aggregate GPU utilization percentage alone.

## Further reading

- NVIDIA CUDA C++ Programming Guide: https://docs.nvidia.com/cuda/cuda-c-programming-guide/
- Nsight Compute documentation: https://docs.nvidia.com/nsight-compute/
- NVIDIA architecture tuning guides: https://docs.nvidia.com/cuda/.

## Mastery evidence

- **Level 1:** Explain SMs, warps, blocks, and memory spaces.
- **Level 2:** Run and profile a small kernel, identifying blocks and memory transfers.
- **Level 3:** Diagnose divergence, occupancy, or memory bottlenecks from profiling evidence.
- **Level 4:** Design a GPU workload mapping and justify resource and memory trade-offs.

## Learning objectives

Explain why GPUs were developed for throughput-oriented workloads, distinguish latency and throughput as performance goals, and identify the kinds of parallel work that map well to GPU execution.

## Why GPUs exist

A CPU is designed to execute a broad range of workloads with low latency, strong control-flow capability, and sophisticated per-thread performance features. A GPU is designed to sustain very high throughput across many operations that can be performed in parallel. The design trade-off is not that one processor is universally faster; each architecture targets different workload characteristics.

Graphics workloads contain many similar operations across many pixels and vertices. Scientific computing, matrix operations, image processing, and machine-learning workloads also contain large amounts of data-parallel work. GPUs provide hardware and memory systems optimized for executing many such operations concurrently.

## Latency versus throughput

Latency is the time required to complete one operation or request. Throughput is the amount of work completed per unit time. A processor can improve throughput by keeping many operations in flight, even if the latency of one operation is not lower.

A CPU often spends substantial resources reducing the latency of a small number of threads: large caches, complex branch prediction, and sophisticated out-of-order execution. A GPU commonly uses many resident threads and switches among ready work to hide some memory latency.

## Parallelism and workload shape

A workload is suitable for a GPU when much of its work can be divided into many similar operations with limited synchronization and data dependency. Adding parallel hardware does not automatically accelerate a serial algorithm. Data transfer, memory access pattern, launch overhead, synchronization, and occupancy can dominate.

Examples:

- Good candidates: vector transformations, matrix multiplication, image filters, many neural-network kernels.
- Less favourable candidates: tiny workloads with large launch/transfer overhead, highly serial dependency chains, or irregular workloads with heavy divergence and poor memory locality.

## A simplified CPU/GPU arrangement

```text
CPU (host)                         GPU (device)
+-------------------+              +----------------------+
| Control and setup | -- launch -> | Many parallel units  |
| OS and application|              | Execute kernel work  |
| Data preparation | < transfer > | Device memory        |
+-------------------+              +----------------------+
```

The CPU often orchestrates work, while the GPU executes kernels over large data sets. Modern heterogeneous systems have more complex memory and interconnect capabilities, but the host/device mental model is a useful starting point.

## Engineering connection

A GPU cloud platform must decide how workloads share devices, how memory is isolated, how data reaches GPUs, and how utilization is measured. Low GPU utilization may be caused by insufficient parallel work, CPU-side input preparation, slow storage, PCIe transfers, synchronization, or resource contention—not necessarily a weak GPU.

## Knowledge check

1. Why are GPUs designed for throughput-oriented workloads?
2. Explain the difference between latency and throughput.
3. Why does a highly serial workload often fail to benefit from a GPU?
4. Name three bottlenecks besides arithmetic throughput.
5. What information would you collect before concluding that a GPU is underutilized?

## Practical investigation

On a machine with an NVIDIA GPU, inspect hardware capabilities without assuming a CUDA development environment is installed:

```bash
nvidia-smi
nvidia-smi --query-gpu=name,memory.total,compute_cap --format=csv
```

The available query fields vary by driver. Record model, memory capacity, driver version, and visible utilization. These are device/driver observations, not a benchmark of a workload.

## Further reading

- NVIDIA CUDA C++ Programming Guide: https://docs.nvidia.com/cuda/cuda-c-programming-guide/
- NVIDIA GPU architecture documentation: https://docs.nvidia.com/cuda/
- *Programming Massively Parallel Processors*, introductory chapters.

## Mastery evidence

- **Level 1:** Explain the CPU/GPU throughput trade-off.
- **Level 2:** Inspect device capabilities and run a small GPU workload where available.
- **Level 3:** Diagnose a GPU workload bottleneck using measurements.
- **Level 4:** Choose CPU/GPU execution and data-movement strategies for a workload and defend the trade-offs.

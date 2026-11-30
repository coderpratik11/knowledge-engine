## Learning objectives

Define a distributed system, explain why engineers distribute workloads across machines, identify the costs introduced by distribution, and distinguish local execution from remote communication.

## What makes a system distributed?

A distributed system consists of multiple independent computing nodes that communicate over a network and coordinate to provide a service or maintain shared state. The nodes have their own processors, memory, operating-system state, and failure modes. They do not share one perfectly reliable global clock or one memory space.

A single application can run across several processes on one computer, but distribution becomes especially important when components run on separate machines. Communication then crosses a network boundary and may be delayed, reordered, duplicated, or lost.

## Why distribute computing?

- **Scale:** Split work or data across machines when one machine cannot handle the workload.
- **Availability:** Continue serving when an individual component or machine fails, provided redundancy and failover are designed correctly.
- **Geography:** Place computation and data closer to users or physical systems.
- **Specialization:** Use different services or hardware for distinct workloads.
- **Organizational boundaries:** Allow independently owned components to evolve through stable interfaces.

Distribution is not free. It introduces network latency, coordination, partial failures, data replication, operational complexity, and new consistency questions.

## A local call is not a remote call

A local function call usually executes within one process and shares its address space. A remote procedure call crosses a communication boundary. The caller must serialize a request, send it, wait for the network and remote process, and interpret a response. The remote service may execute successfully even if the response is lost.

This creates uncertainty: after a timeout, the caller may not know whether the operation was never received, was received but not executed, completed but the reply was lost, or is still running.

## A simple distributed architecture

```text
Client
  |
  v
API service  ---- network ---->  Account service
  |                                  |
  v                                  v
Cache                              Database
```

This diagram is intentionally simple. Each arrow represents a boundary with latency, protocol, authentication, timeout, retry, and failure semantics. A design review should ask what happens when any node or link fails and what the caller can safely conclude.

## Time and observation

Two machines may have clocks that differ. Even when synchronized, clock readings have uncertainty and drift. A timestamp from one node cannot always be used as a definitive ordering of events on another node. Distributed systems often need causal metadata, sequence numbers, consensus, or carefully defined transaction semantics.

## Failure is normal, not exceptional

A machine can crash while others remain healthy. A network path can drop packets while both endpoints continue running. A process can be slow enough to miss a deadline without being dead. Storage can become unavailable independently from compute. These are partial failures: a subset of the system fails while the remainder continues to operate.

A distributed design must define what users observe under these conditions. Redundancy alone does not guarantee correctness; replicas can disagree, leaders can be isolated, and retries can duplicate effects.

## Engineering connection

Cloud control planes, distributed storage, service platforms, DNS, messaging systems, and AI inference clusters are distributed systems. CloudStack management components coordinate resource state; Ceph nodes maintain distributed placement and recovery; Kubernetes controllers continuously reconcile observed state with desired state.

These systems share recurring problems: remote state, uncertain failure detection, coordination, recovery, and consistency.

## Knowledge check

1. What distinguishes a distributed system from a single process?
2. Why is a remote call fundamentally different from a local function call?
3. Give an example of a partial failure.
4. Why does a timeout not prove that a remote operation did not execute?
5. Name two costs introduced by distributing a workload.

## Practical thought experiment

Design a service with an API node and a database node. Consider four cases: the API process crashes, the database crashes, the network drops requests, and the database commits a write but its response is lost. For each, write what the client knows and does not know. Do not jump to retries until you understand the ambiguity.

## Further reading

- *Designing Data-Intensive Applications*, chapters 1 and 8.
- Martin Kleppmann, [Designing Data-Intensive Applications resources](https://dataintensive.net/).
- Google, [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/).

## Mastery evidence

- **Level 1:** Explain distribution and its core trade-offs.
- **Level 2:** Draw a request path across multiple nodes and identify boundaries.
- **Level 3:** Analyse partial failures and uncertain outcomes.
- **Level 4:** Propose a distributed architecture with explicit assumptions and failure semantics.

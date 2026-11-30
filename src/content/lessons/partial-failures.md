## Learning objectives

Explain partial failure, identify common failure modes in networked systems, distinguish timeout from confirmed failure, and reason about retries and failure detection without creating duplicate effects.

## What is a partial failure?

In a single computer, a process may be able to observe many local failures directly: a function returns an error, a file descriptor is invalid, or a process exits. In a distributed system, one component may become unreachable while other components continue running. There is no universal observer that instantly knows the true state of every node.

A **partial failure** occurs when some components or communication paths fail while other parts of the system remain operational. This is one of the defining difficulties of distributed computing.

## Common failure modes

| Failure | What may be observed | What cannot be safely assumed |
|---|---|---|
| Process crash | Connection closes or requests stop | All in-flight work was rolled back |
| Network loss | Request or response disappears | The remote operation did not execute |
| Network delay | Response arrives late | The remote node is dead |
| Node overload | High latency, queue growth | The node is permanently unavailable |
| Storage failure | Read/write errors or stalls | Every replica has the same state |
| Partial partition | Some peers communicate, others cannot | All nodes agree on who is reachable |

## The timeout ambiguity

Suppose a client submits a payment request. The server receives it, records the payment, and sends a response. The network drops the response. The client waits until its deadline and sees a timeout.

The client knows only that it did not receive a response before the deadline. It does not know whether the server received the request or whether the payment committed.

Blindly retrying may create a duplicate payment. Never retrying may leave the user uncertain even if the original request never arrived. This is why idempotency keys, durable request identifiers, status queries, and transaction design matter.

## Failure detection is suspicion

A heartbeat can show that a peer recently communicated. A missed heartbeat can indicate a crash, overload, a network delay, or a partition. A timeout-based detector makes a decision based on a chosen threshold; it cannot prove physical failure in an asynchronous network with unbounded delay.

Short thresholds detect problems quickly but risk false suspicion. Long thresholds reduce false positives but delay recovery. The appropriate values depend on workload and failure objectives.

## Retries can amplify failure

When a downstream service slows down, many clients may time out and retry simultaneously. The additional requests increase load, making the service slower and causing more retries. This feedback loop can turn an overload into an outage.

Safer patterns include bounded retries, exponential backoff, random jitter, retry budgets, circuit breakers, load shedding, and idempotent operations. Retrying at multiple layers can multiply traffic unexpectedly; retry ownership should be explicit.

## Engineering connection

In a cloud control plane, a management service may time out while a hypervisor agent is still creating a VM. A retry must not blindly create another VM. A storage controller may lose contact with a node while the node continues operating. Recovery logic must account for stale state, fencing, and duplicate commands.

## Knowledge check

1. Why does a timeout not establish that a remote operation failed?
2. What is the difference between a node crash and a network partition from another node's perspective?
3. Why can an aggressive heartbeat timeout be harmful?
4. How can retries amplify an overload?
5. What properties would make a retried create-resource operation safe?

## Practical investigation

Use a small HTTP service and client, then introduce delay or dropped responses with a controlled local proxy or test harness. Record separately: whether the server received the request, whether it committed the operation, and whether the client received the reply. Never run destructive fault-injection experiments against production systems.

## Further reading

- *Designing Data-Intensive Applications*, chapter 8, The Trouble with Distributed Systems.
- AWS Builders' Library, [Timeouts, retries, and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).
- Google SRE Book, [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/).

## Mastery evidence

- **Level 1:** Explain partial failures and timeout ambiguity.
- **Level 2:** Reproduce a delayed or dropped response in a controlled test.
- **Level 3:** Diagnose retry amplification and duplicate-operation risk.
- **Level 4:** Design failure detection and retry semantics with explicit safety guarantees.

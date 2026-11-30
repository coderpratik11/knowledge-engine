## Learning objectives

Turn an ambiguous system idea into explicit functional requirements, non-functional requirements, constraints, assumptions, and measurable acceptance criteria.

## Why requirements come before architecture

A design cannot be evaluated without knowing what it is expected to do and under what conditions. “Build a scalable service” is not an engineering requirement: it does not define workload, latency, availability, data guarantees, security boundaries, or cost limits.

Requirements engineering reduces ambiguity before implementation. It makes the problem explicit so competing architectures can be compared against the same goals.

## Functional requirements

Functional requirements describe observable capabilities or behaviour. For an image storage service, examples might include:

- A user can upload an image.
- A user can retrieve an image by identifier.
- The service can delete an image subject to authorization and retention rules.
- The service records metadata and ownership.

Good requirements define behaviour, actors, inputs, outputs, and important edge cases. “Support uploads” is incomplete until file sizes, formats, authentication, duplicate handling, and error behaviour are understood.

## Non-functional requirements

Non-functional requirements describe quality attributes and constraints:

- Latency: e.g. a stated percentile target under a defined workload.
- Throughput: requests or bytes processed per unit time.
- Availability: service availability over a measurement window.
- Durability: probability or guarantee of retaining acknowledged data.
- Consistency: what reads may observe after writes.
- Security: authentication, authorization, isolation, encryption, and auditability.
- Operability: monitoring, recovery, deployment, and support expectations.
- Cost: infrastructure and operational budgets.

These attributes can conflict. Stronger durability may increase write latency. More replicas can improve availability but increase cost and consistency complexity.

## Constraints and assumptions

A constraint is a boundary that the design must respect, such as a fixed cloud provider, data residency, existing database, hardware type, regulatory requirement, or delivery deadline. An assumption is something treated as true until validated, such as expected peak traffic or average object size.

Record assumptions explicitly. Unstated assumptions are a common source of architecture failure.

## Make requirements measurable

Weak: “The API should be fast.”

Stronger: “For the stated request mix and load profile, the service should maintain p95 latency below 150 ms at 2,000 requests per second, excluding client network time.”

This example is only meaningful if workload mix, test duration, dependency conditions, and measurement boundaries are also defined.

## A requirements template

| Category | Questions |
|---|---|
| Users and actors | Who uses the system and what are their permissions? |
| Functional behaviour | What operations must succeed? |
| Workload | How much traffic, data, concurrency, and growth? |
| Performance | What latency and throughput objectives? |
| Reliability | What availability, durability, and recovery objectives? |
| Consistency | What must readers observe after writes? |
| Security | What trust boundaries and threats exist? |
| Operations | How is the system deployed, monitored, and recovered? |
| Constraints | What technologies, regions, budgets, or rules are fixed? |

## Engineering connection

A cloud control plane has requirements beyond API correctness: resource creation must be safe under retries, state must reconcile after agent restarts, operations need audit trails, and a management-plane outage may or may not affect running workloads. Those requirements drive its control-plane/data-plane separation and recovery design.

## Knowledge check

1. Give two functional and two non-functional requirements for a file service.
2. Why is “high availability” not measurable without a definition?
3. What is the difference between a constraint and an assumption?
4. Why should latency objectives specify percentiles and workload?
5. Give an example of two requirements that may conflict.

## Practical investigation

Choose a small service you know. Write five functional requirements, five non-functional requirements, and five explicit assumptions. For each quantitative requirement, specify the unit, measurement boundary, workload, and time window.

## Further reading

- Google SRE Book: https://sre.google/sre-book/table-of-contents/
- AWS Well-Architected Framework: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html
- ISO/IEC/IEEE 29148, *Requirements Engineering* (standard overview and institutional access may vary).

## Mastery evidence

- **Level 1:** Separate functional, non-functional, assumptions, and constraints.
- **Level 2:** Produce a measurable requirements specification for a small service.
- **Level 3:** Identify ambiguity, conflicting objectives, and missing assumptions in a proposed design.
- **Level 4:** Negotiate and defend measurable requirements that guide an architecture.

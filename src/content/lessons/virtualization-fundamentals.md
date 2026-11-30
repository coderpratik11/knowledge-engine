## Learning objectives

Explain virtualization as an abstraction and isolation technique, distinguish virtual machines from containers, and describe the roles of a hypervisor and hardware-assisted virtualization.

## The problem virtualization addresses

A physical server has finite CPU, memory, storage, and network capacity. Historically, one application or operating system could be tied closely to one physical machine, leaving resources underused and making provisioning slow. Virtualization allows one physical system to host multiple isolated execution environments while sharing the underlying hardware.

Virtualization is broader than virtual machines. It is the creation of a logical view of a resource that differs from its physical implementation. Storage volumes, virtual networks, memory, and compute can all be virtualized.

## Virtual machines

A virtual machine presents a guest operating system with virtual hardware: virtual CPUs, memory, disks, and network interfaces. A hypervisor manages the mapping between guest-visible resources and physical resources.

```text
+----------------------+  +----------------------+
| Guest OS and apps    |  | Guest OS and apps    |
| VM 1                 |  | VM 2                 |
+----------------------+  +----------------------+
|             Hypervisor / VMM                   |
+-----------------------------------------------+
| Physical CPU | RAM | Storage | NIC             |
+-----------------------------------------------+
```

A guest OS behaves as though it owns a machine, but its operations are mediated by the virtualization stack. CPU execution, memory translation, and device I/O each have their own mechanisms and performance implications.

## Hypervisor responsibilities

A hypervisor creates and manages virtual machine execution, allocates virtual CPUs and memory, handles privileged operations, and provides virtual devices. It must isolate guests while sharing physical resources.

Two broad classifications are often taught: Type 1 hypervisors run directly on hardware, while Type 2 hypervisors run on top of a host operating system. Real products can blur this simplified distinction. KVM is implemented as kernel functionality and is commonly paired with QEMU for machine/device emulation.

## Hardware assistance

Modern processors provide virtualization extensions that help a hypervisor run guest code efficiently while retaining control over privileged operations. Memory virtualization also uses hardware translation support. Exact details differ across Intel VT-x, AMD-V, and processor generations.

Virtualization does not mean every guest instruction is emulated. Much guest code executes directly on the CPU, while privileged or special operations are controlled or intercepted by the virtualization layer.

## Virtualization versus containers

A traditional VM contains a guest kernel. A Linux container generally shares the host kernel while using namespaces for isolation and cgroups for resource control. Containers are not miniature VMs; their security and isolation boundaries are different.

| Aspect | Virtual machine | Linux container |
|---|---|---|
| Kernel | Guest kernel per VM | Shared host kernel |
| Isolation basis | Hardware virtualization and VMM | Namespaces, cgroups, kernel mechanisms |
| Guest OS | Independent guest OS | Host-kernel compatible userspace |
| Typical use | Strong OS separation and heterogeneous guests | Lightweight application packaging and isolation |

## Trade-offs

Virtualization improves consolidation and flexibility, but introduces scheduling contention, memory overhead, I/O paths, device emulation or paravirtualization choices, and operational complexity. A VM can be slower because of noisy neighbours or host pressure even when the guest sees apparently available CPU and memory.

## Engineering connection

Apache CloudStack orchestrates virtual resources, while KVM provides the virtualization foundation on Linux hosts. Understanding the layers helps distinguish an orchestration failure from a hypervisor failure, a guest-kernel issue, or physical hardware contention.

## Knowledge check

1. What problem does virtualization solve?
2. What is the hypervisor responsible for?
3. Why is it incorrect to say that every VM instruction is emulated?
4. How does a Linux container differ from a VM in kernel ownership?
5. Name two performance costs or contention points in a virtualized host.

## Practical investigation

On a Linux host, inspect virtualization support and running virtualization processes without changing system state:

```bash
lscpu | grep -i virtualization
lsmod | grep -E '^kvm'
ps -ef | grep -E '[q]emu|[l]ibvirt'
```

The output depends on hardware, kernel configuration, permissions, and installed tools. These commands provide clues; they do not prove that a particular guest is correctly isolated or performing well.

## Further reading

- Linux kernel documentation: KVM https://docs.kernel.org/virt/kvm/index.html
- QEMU documentation: https://www.qemu.org/docs/master/
- *Computer Organization and Design* for CPU and memory foundations.

## Mastery evidence

- **Level 1:** Explain virtualization, VMs, containers, and hypervisor responsibilities.
- **Level 2:** Identify virtualization support and inspect a host's virtualization processes.
- **Level 3:** Diagnose whether a VM issue belongs to orchestration, hypervisor, guest, or hardware layers.
- **Level 4:** Design compute isolation and resource allocation while defending security and performance trade-offs.

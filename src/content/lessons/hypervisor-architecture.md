## Learning objectives

Describe the main components of a hypervisor, explain how guest CPU execution and memory virtualization work at a high level, and distinguish device emulation from paravirtualized I/O.

## Virtual machine monitor

A hypervisor, often called a virtual machine monitor (VMM), manages guest execution and mediates access to physical resources. It exposes a virtual hardware contract to the guest. The guest OS uses that contract without needing to know the exact physical machine layout.

A VMM must answer several questions: which physical CPU runs a virtual CPU, where guest memory resides, how guest physical addresses are mapped, how device operations are handled, and how resources are isolated among guests.

## CPU virtualization

A virtual CPU (vCPU) is a guest-visible processor context. It is not necessarily a dedicated physical core. The host scheduler schedules the thread representing a vCPU onto a physical CPU. If the host is oversubscribed, a guest's runnable vCPU may wait even though the guest believes it has a CPU available.

Hardware virtualization extensions allow guest code to execute directly in a controlled guest mode. Certain privileged events cause a transition to the hypervisor, which can emulate, validate, or handle the operation. The exact transition model differs by architecture.

## Memory virtualization

A guest commonly sees guest physical addresses. The host must map guest physical memory to machine physical memory. Hardware-assisted nested translation—Intel Extended Page Tables (EPT) or AMD Nested Page Tables (NPT)—allows the processor to combine guest virtual-to-guest physical translation with guest physical-to-machine physical translation.

This extra translation can affect performance, especially on TLB misses and page walks. Huge pages and page-table design can influence translation cost, but they have trade-offs such as allocation pressure and fragmentation.

## Device models and I/O

A VM may use an emulated device that imitates a familiar hardware interface. Emulation can provide compatibility but may be expensive because device operations require more software handling. Paravirtualized devices provide a guest-aware interface designed for virtualization, reducing some overhead by using shared queues and notifications.

For example, virtio defines interfaces for virtualized devices such as network and block devices. The guest driver and host backend cooperate through queues rather than pretending every operation is a legacy physical device transaction.

## Simplified I/O path

```text
Guest application
      ↓
Guest OS and virtual device driver
      ↓
Virtual device interface / queue
      ↓
VMM or host backend
      ↓
Host kernel and physical driver
      ↓
Physical NIC or storage device
```

The actual path depends on configuration and acceleration: vhost, vhost-user, SR-IOV, device passthrough, and other mechanisms can bypass or change parts of the path.

## Isolation and resource scheduling

The hypervisor enforces boundaries between guests, while the host kernel and device hardware participate in scheduling and isolation. CPU limits, memory ballooning, I/O throttling, pinning, NUMA placement, and huge pages can materially affect performance.

Isolation is not merely a feature toggle. It relies on correct hardware, firmware, kernel, hypervisor, device, and configuration behaviour. Device passthrough may improve performance but can reduce flexibility for migration and sharing.

## Engineering connection

When a VM has high network latency, investigate the guest driver, virtual NIC model, host vCPU scheduling, vhost path, physical NIC queues, and physical network. When a VM cannot migrate, inspect device passthrough, CPU model compatibility, memory backing, and migration constraints.

## Knowledge check

1. Why is a vCPU not necessarily a dedicated physical CPU core?
2. What are guest virtual, guest physical, and machine physical addresses?
3. What problem do EPT and NPT solve?
4. How does a paravirtualized device differ from an emulated device?
5. Why can device passthrough improve I/O but complicate live migration?

## Practical investigation

On a Linux virtualization host, inspect the virtualization processes and available libvirt information if installed:

```bash
ps -eLo pid,tid,psr,comm | grep -E 'qemu|CPU'
virsh list --all
virsh dominfo <domain-name>
virsh domiflist <domain-name>
```

Use read-only inspection first. Do not change live VM pinning, device assignment, or memory configuration on a production host during a learning exercise.

## Further reading

- KVM documentation: https://docs.kernel.org/virt/kvm/index.html
- QEMU documentation: https://www.qemu.org/docs/master/
- Virtio specifications: https://www.oasis-open.org/committees/tc_home.php?wg_abbrev=virtio

## Mastery evidence

- **Level 1:** Explain vCPU, nested memory translation, and device models.
- **Level 2:** Inspect vCPU threads, VM definitions, and virtual device configuration.
- **Level 3:** Trace a VM performance or compatibility issue through the hypervisor stack.
- **Level 4:** Design a virtualization host and defend CPU, memory, I/O, and isolation choices.

## Learning objectives

Explain why an operating system exists, distinguish kernel and user space, identify the main responsibilities of a kernel, and describe how the OS provides controlled abstractions over hardware resources.

## The problem an operating system solves

A computer can execute machine instructions without a general-purpose operating system. A small embedded device may run one fixed program directly on its hardware. General-purpose computers, however, run many programs that need CPU time, memory, storage, devices, and communication at the same time.

If every application directly controlled the hardware, applications would interfere with one another. One program could overwrite another program's memory, monopolize a device, or leave hardware in an unusable state. Every application would also need to understand the details of every device.

An operating system provides **resource management, isolation, and abstractions**. It allows programs to use resources through controlled interfaces while the OS arbitrates conflicts and enforces protection.

## Kernel and user space

The **kernel** is the privileged core of the operating system. It manages CPU scheduling, virtual memory, device access, filesystems, networking, and security mechanisms. Ordinary applications execute in **user space**, where hardware access and privileged instructions are restricted.

This separation is supported by processor privilege levels and memory protection. When an application needs a protected service, it requests the kernel through a controlled transition such as a system call.

```text
+-----------------------------------------------+
| User space                                    |
| Applications | shell | libraries | runtimes   |
+-------------------- system call --------------+
| Kernel space                                  |
| Scheduler | VM | filesystem | network | drivers|
+-----------------------------------------------+
| Hardware: CPU | RAM | disks | NIC | devices   |
+-----------------------------------------------+
```

This diagram is a conceptual view. Real kernels have more subsystems and hardware interactions, but the boundary is the essential idea.

## What the kernel manages

### CPU and execution

The kernel creates and manages processes and threads, chooses which runnable thread should execute, handles interrupts, and switches execution when required. The CPU executes instructions; the scheduler decides which eligible task receives CPU time.

### Memory

The kernel and processor memory-management hardware cooperate to give processes protected virtual address spaces. A process works with virtual addresses; address translation maps those addresses to physical memory under OS-controlled page-table structures.

### Devices and I/O

Drivers translate generic OS operations into device-specific commands. An application can read a file or send data through a socket without knowing the electrical and register-level details of the disk controller or NIC.

### Files and networking

The OS provides abstractions such as files, file descriptors, sockets, and network interfaces. The kernel tracks state and mediates access to the underlying resources.

## Mechanisms and policies

A useful distinction is between **mechanism** and **policy**. A mechanism makes an action possible; a policy decides when or to whom it should be applied. A timer interrupt is a mechanism that can return control to the kernel. A CPU scheduling policy selects which runnable task should run next.

This distinction helps when comparing operating systems and investigating performance: the ability to preempt a task is different from the policy used to choose the next task.

## Protection and isolation

Memory protection prevents a normal process from freely accessing arbitrary physical memory or another process's address space. Privilege checks restrict access to sensitive instructions and devices. These controls do not make software invulnerable, but they create boundaries that the OS can enforce.

Isolation has costs. Context switches, system calls, page-table management, copying, and synchronization consume resources. Operating-system design continually balances protection, flexibility, and performance.

## Engineering connection

When a CloudStack-managed VM experiences high CPU steal time, the OS and hypervisor scheduling layers both matter. When a container exceeds a memory limit, Linux cgroups and kernel memory accounting matter. When a service cannot open a file, permissions, file descriptors, system calls, and filesystem state may all be involved.

The operating system is not merely a layer that starts applications. It is an active resource manager on the critical path of application execution.

## Knowledge check

1. What problem would occur if every application could directly program all devices?
2. What is the difference between kernel space and user space?
3. Give one example each of CPU, memory, and I/O management.
4. Explain the difference between a mechanism and a policy.
5. Why does isolation sometimes have a performance cost?

## Practical investigation

Run these commands on Linux and explain what each reveals:

```bash
uname -a
ps -o pid,ppid,stat,comm -p $$
cat /proc/$$/status | head -20
ls -l /proc/$$/fd
```

`uname` identifies kernel and system information. `ps` displays process relationships and state. `/proc/<pid>/status` exposes kernel-maintained process metadata. `/proc/<pid>/fd` shows the process's open file descriptors. These are observations of kernel-managed state, not separate databases maintained by the shell.

## Further reading

- *Operating Systems: Three Easy Pieces*, introduction and virtualization/concurrency/persistence sections: https://pages.cs.wisc.edu/~remzi/OSTEP/
- Linux kernel documentation: https://docs.kernel.org/
- Linux man-pages project: https://man7.org/linux/man-pages/

## Mastery evidence

- **Level 1:** Explain why an OS and kernel exist.
- **Level 2:** Inspect process, kernel, and file-descriptor state using Linux interfaces.
- **Level 3:** Trace a resource-access failure across application and kernel boundaries.
- **Level 4:** Defend isolation, resource-management, and performance trade-offs for a workload.

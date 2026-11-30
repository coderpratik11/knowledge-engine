## Learning objectives

Explain what a system call is, why applications use one, how control transitions from user mode to kernel mode, and how a return value communicates success or failure.

## Why system calls exist

An application normally runs with restricted privileges. It cannot directly perform every operation needed to interact with the machine. Reading a file, creating a process, allocating certain resources, or sending data through a socket may require the kernel to validate permissions and coordinate shared resources.

A **system call** is a defined interface through which a program requests a service from the kernel. It is a boundary between unprivileged application execution and privileged operating-system functionality.

A system call is not the same thing as an ordinary function call. An ordinary function call transfers control within the current process's execution context. A system call crosses a hardware-enforced privilege boundary and enters kernel-controlled code.

## The basic path

```text
Application code
      |
      v
Library/API wrapper (for example, libc)
      |
      v
System-call number + arguments
      |
      v
CPU transition to privileged kernel entry
      |
      v
Kernel validates arguments and performs operation
      |
      v
Return value / error
      |
      v
Application continues in user space
```

The precise instruction and register convention depend on the processor architecture and operating system ABI. On Linux x86-64, the `syscall` instruction is commonly used for system-call entry. The kernel uses the system-call number to dispatch to the requested implementation.

## A concrete example: reading a file

An application calls a library function such as `read(fd, buffer, count)`. The wrapper arranges the system-call number and arguments according to the ABI and enters the kernel. The kernel checks the file descriptor, validates the user buffer and requested length, obtains data through the relevant filesystem and cache/device paths, and returns a byte count or an error.

The operation may not require physical disk I/O every time. Data could already be in the page cache. The key point is that the application asks the kernel to perform a controlled operation; it does not directly command the storage device.

## Return values and errors

A successful `read` can return a positive byte count, zero for end-of-file, or -1 at the C library interface with `errno` set to explain an error. Other system calls have different return conventions. Programs must read the documented contract rather than assume all operations return a simple boolean.

Partial operations are possible. A read or write may transfer fewer bytes than requested, so robust code checks the returned count and handles the remaining work where appropriate.

## System calls versus library functions

A library function may do substantial work entirely in user space, may call one system call, or may call several. For example, formatted output can perform formatting in a library before eventually writing bytes to a file descriptor. Buffered I/O may delay the underlying write until a buffer is flushed.

Therefore, seeing a function call in source code does not imply exactly one system call occurs.

## Performance implications

A system call involves a controlled transition, kernel entry/exit work, validation, and sometimes scheduling or I/O waits. The overhead depends on the architecture, kernel, workload, and whether the operation blocks. Batching operations can reduce per-call overhead, but batching may increase latency or memory use. The correct optimization depends on measurement.

## Failure scenarios

- Invalid file descriptor: the kernel rejects the request.
- Permission denied: access checks fail.
- Interrupted operation: a signal may interrupt a blocking call.
- Short read/write: fewer bytes move than requested.
- Blocking I/O: the calling thread may wait for a resource.
- Invalid pointer or length: the kernel cannot safely access the requested user memory.

## Practical investigation

Trace a short command with `strace`:

```bash
strace -e trace=openat,read,write,close echo "hello"
```

Observe that the visible `echo` operation can involve file-opening and writing system calls. The exact calls vary by shell, executable, dynamic loader, and environment.

For a small C program, compare source-level function calls with the system calls observed by `strace`. Do not infer the syscall count solely from the number of functions in the source.

## Knowledge check

1. Why can't an ordinary user-space function safely perform every privileged operation?
2. How is a system call different from a normal function call?
3. Why might one library function produce several system calls—or none?
4. What does a short read mean?
5. What does `strace` reveal that source code alone does not?

## Further reading

- Linux man-pages: `syscalls(2)`, `read(2)`, `write(2)`, and `strace(1)`.
- Linux kernel documentation: https://docs.kernel.org/
- *The Linux Programming Interface*, chapters on system calls and file I/O.

## Mastery evidence

- **Level 1:** Explain the user/kernel boundary and system-call purpose.
- **Level 2:** Trace system calls made by a program.
- **Level 3:** Diagnose permission, blocking, interruption, and partial-I/O behaviour.
- **Level 4:** Design an efficient application I/O strategy and defend the syscall/batching trade-offs.

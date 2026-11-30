## Learning objectives

Explain why network protocols are layered, distinguish the OSI reference model from the practical TCP/IP suite, and trace encapsulation from an application message to a link-layer frame.

## Why layering exists

A network application should not need to implement electrical signalling, Ethernet frame checks, IP routing, and transport reliability every time it sends data. Layering divides responsibilities into interfaces. Each layer provides a service to the layer above and uses a service from the layer below.

Layering enables independent development and interoperability, but real systems do not always fit perfectly into textbook boxes. Tunnels, offloads, proxies, encryption, and middleboxes can make the actual path more complicated.

## OSI reference model

The OSI model describes seven conceptual layers:

| Layer | Name | Example responsibility |
|---:|---|---|
| 7 | Application | Protocol semantics such as HTTP or DNS |
| 6 | Presentation | Data representation, encoding, transformations |
| 5 | Session | Dialog and session coordination concepts |
| 4 | Transport | End-to-end process communication, TCP/UDP |
| 3 | Network | Logical addressing and routing, IP |
| 2 | Data link | Local-link frames and MAC addressing, Ethernet |
| 1 | Physical | Signals, media, connectors, and bit transmission |

OSI is a reference model, not a requirement that every implementation contain seven separate software modules. Some of its layer boundaries are conceptual and overlap in real protocols.

## TCP/IP model

A commonly used practical model groups network functions into four layers:

| TCP/IP layer | Typical protocols or functions |
|---|---|
| Application | HTTP, DNS, DHCP, SSH, TLS-related application use |
| Transport | TCP, UDP |
| Internet | IPv4, IPv6, ICMP |
| Link | Ethernet, Wi-Fi, physical transmission |

Different textbooks use a five-layer teaching model that separates physical from link. The important point is the responsibilities and encapsulation, not memorizing one mapping table.

## Encapsulation

When an application sends data, each layer may add metadata needed by the corresponding peer layer. For example:

```text
Application data
    ↓ add TCP header
TCP segment
    ↓ add IP header
IP packet
    ↓ add Ethernet header and trailer
Ethernet frame
    ↓ encode as signals/bits
Physical transmission
```

At the receiver, the process is reversed: the link layer validates and removes its framing, the IP layer processes the packet, the transport layer delivers data to the correct socket, and the application interprets the payload.

Encapsulation is not always a simple one-header-per-layer stack. A packet may be encapsulated inside tunnels, encrypted, segmented, coalesced, or processed by hardware offloads.

## Addressing at different layers

- Ethernet uses link-layer addresses to deliver a frame on a local link.
- IP uses network-layer addresses so routers can forward packets between networks.
- TCP and UDP use port numbers to identify transport endpoints on a host.
- Application protocols define their own names and identifiers, such as hostnames and URLs.

These identifiers solve different problems. A MAC address is not a substitute for an IP address; a TCP port is not a process identifier that is globally meaningful across machines.

## Engineering connection

When troubleshooting a service, ask which layer's responsibility is failing. A host may have a valid Ethernet link but no IP address. It may have an IP route but a blocked TCP port. A TCP connection may succeed while TLS certificate validation fails. HTTP may respond with an application-level error despite healthy lower layers.

Layered diagnosis prevents an application error from being mislabelled as a routing problem, and prevents a physical-link issue from being debugged only at the application layer.

## Knowledge check

1. Why is layering useful?
2. What is the difference between a packet and a frame in the common TCP/IP discussion?
3. Why do both MAC addresses and IP addresses exist?
4. Can a TCP connection be established while an HTTP request still fails? Explain.
5. Why should the OSI model not be treated as a literal diagram of every implementation?

## Practical investigation

On Linux:

```bash
ip link
ip address
ip route
ss -tuna
```

Inspect link state, interface addresses, routing decisions, and transport sockets. Then capture traffic on a suitable interface:

```bash
sudo tcpdump -ni any 'arp or icmp or tcp'
```

Generate a ping or a TCP connection to a known endpoint and identify link, network, and transport information in the capture. A capture on `any` may show Linux cooked headers rather than raw Ethernet headers; capture on a physical interface when you need to inspect Ethernet framing.

## Further reading

- RFC 1122, *Requirements for Internet Hosts — Communication Layers*: https://www.rfc-editor.org/rfc/rfc1122
- RFC 9293, *Transmission Control Protocol*: https://www.rfc-editor.org/rfc/rfc9293
- *Computer Networking: A Top-Down Approach*, introductory chapters.

## Mastery evidence

- **Level 1:** Explain layer responsibilities and encapsulation.
- **Level 2:** Identify layer information in `ip`, `ss`, and packet captures.
- **Level 3:** Isolate a failure to a protocol layer using evidence.
- **Level 4:** Design a layered protocol path and defend where functions belong.

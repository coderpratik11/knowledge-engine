## Learning objectives

Interpret IPv4 addresses as 32-bit values, explain subnet masks and CIDR prefixes, calculate network and host portions, and understand longest-prefix route matching.

## IPv4 is a 32-bit address

An IPv4 address contains 32 bits, conventionally written as four decimal octets. Each octet contains eight bits and ranges from 0 to 255.

For example, `192.0.2.10` can be represented as:

```text
192      . 0        . 2        . 10
11000000 . 00000000 . 00000010 . 00001010
```

The dotted-decimal notation is for people. Routers and host networking stacks operate on the address as a 32-bit value and apply masks and forwarding rules to its bits.

## Prefix length and subnet mask

CIDR notation appends a prefix length, such as `/24`. The prefix length indicates how many leading bits identify the network portion. A `/24` mask has 24 ones followed by eight zeros:

```text
11111111.11111111.11111111.00000000
255.255.255.0
```

The network address is calculated by a bitwise AND between the IP address and the subnet mask. The host portion is the remaining bits.

## Worked example: 192.0.2.130/26

A `/26` prefix leaves six host bits. Its mask is `255.255.255.192`, so the last-octet block size is 64. The possible ranges in the final octet are 0–63, 64–127, 128–191, and 192–255.

The address 130 lies in the 128–191 block:

- Network address: `192.0.2.128`
- Broadcast address: `192.0.2.191`
- Host portion: 6 bits
- Total addresses in the block: \(2^6=64\)
- Conventional usable host addresses: 62, excluding network and broadcast addresses for this ordinary IPv4 subnet model

Special-purpose ranges and point-to-point links can have different operational rules; do not apply the conventional usable-host formula blindly to every prefix.

## Why prefixes matter to routing

Routers may have many routes that match a destination address. The longest-prefix-match rule chooses the most specific matching route. A `/24` route is more specific than a `/16`, which is more specific than a `/8`.

This is one reason CIDR matters beyond calculating host counts: it allows flexible route aggregation and specific exceptions.

## Engineering connection

- VPC and VNet design depends on allocating non-overlapping prefixes.
- VLANs create separate Layer 2 broadcast domains, while IP subnets define Layer 3 addressing boundaries; they are often mapped one-to-one but are not the same concept.
- Incorrect masks cause unexpected reachability and ARP behaviour.
- Route aggregation reduces routing-table size, while overly broad routes can hide a more specific intended path.

## Knowledge check

1. Write `10.20.30.40` as four binary octets.
2. What mask corresponds to `/20`?
3. How many total addresses are in a `/27` block?
4. Find the network and broadcast addresses for `172.16.5.77/28`.
5. A router has routes `10.0.0.0/8`, `10.20.0.0/16`, and `10.20.4.0/24`. Which route matches `10.20.4.19`?

## Practical investigation

Use Python's standard library to verify a calculation:

```bash
python3 - <<'PY'
import ipaddress
network = ipaddress.ip_interface('192.0.2.130/26').network
print('network:', network.network_address)
print('broadcast:', network.broadcast_address)
print('mask:', network.netmask)
print('total addresses:', network.num_addresses)
PY
```

Then inspect your own interface and route table with `ip address` and `ip route`. Do not assume your local subnet is always a `/24`.

## Further reading

- RFC 4632, *Classless Inter-domain Routing (CIDR)*: https://www.rfc-editor.org/rfc/rfc4632
- RFC 1918, *Address Allocation for Private Internets*: https://www.rfc-editor.org/rfc/rfc1918
- Linux `ip-address(8)` and `ip-route(8)` manual pages.

## Mastery evidence

- **Level 1:** Convert addresses and calculate subnet boundaries.
- **Level 2:** Verify subnet calculations with tools and inspect a host route table.
- **Level 3:** Diagnose overlapping prefixes, incorrect masks, and unexpected route selection.
- **Level 4:** Design an address plan and defend prefix aggregation and segmentation choices.

## Learning objectives

Explain the difference between a bit pattern and the meaning assigned to it; distinguish unsigned and signed integer interpretations; understand byte ordering, character encoding, and why data representation is a contract between software and hardware.

## A bit pattern does not explain itself

A sequence of bits is just a sequence of states until a convention gives it meaning. The eight-bit pattern `01000001` can be interpreted as the unsigned integer 65, as the ASCII character `A`, or as one field inside a larger protocol structure. The bits are the same; the interpretation depends on the type, encoding, width, and context.

This is a foundational systems idea: **representation and interpretation are separate**. Software bugs often occur when two components disagree about width, signedness, byte order, encoding, or layout.

## Bits, bytes, and widths

A bit stores one binary digit. A byte is eight bits on modern general-purpose systems. A multi-byte value occupies multiple byte positions in memory. Its width determines how many bit patterns are available:

\[
\text{number of patterns}=2^n
\]

For an unsigned integer of width \(n\), the range is:

\[
0\leq x\leq 2^n-1
\]

For eight bits, there are 256 patterns and the unsigned range is 0 through 255.

## Signed integers and two's complement

Computers need a convention for representing negative integers. A widely used convention is **two's complement**. For an \(n\)-bit value, the signed range is:

\[
-2^{n-1}\leq x\leq 2^{n-1}-1
\]

For eight bits, this is -128 through +127. The same eight-bit pattern can have different values under unsigned and signed interpretation. `11111111` is 255 as unsigned 8-bit data and -1 as signed two's-complement data.

To form the two's-complement representation of a negative value: represent its positive magnitude in the fixed width, invert all bits, then add one. For +5 in eight bits:

```text
+5:       00000101
invert:   11111010
add one:  11111011  = -5
```

Why does this work? In fixed-width arithmetic, negation is computed modulo \(2^n\). The bitwise complement of a value plus one produces its additive inverse in that modular system.

## Unsigned versus signed interpretation

| Pattern (8 bits) | Unsigned interpretation | Signed interpretation |
|---|---:|---:|
| `00000000` | 0 | 0 |
| `00000101` | 5 | 5 |
| `01111111` | 127 | 127 |
| `10000000` | 128 | -128 |
| `11111111` | 255 | -1 |

The most significant bit is the sign indicator in two's complement, but it is not a separate sign-magnitude bit. The whole pattern participates in the value.

## Overflow and fixed-width arithmetic

An \(n\)-bit operation has a finite representable range. For unsigned arithmetic, values wrap modulo \(2^n\) if the operation is performed in a fixed-width type and the language/runtime defines that behaviour. Signed overflow rules vary by programming language and should never be assumed to be identical across C, C++, Go, or hardware instructions.

For example, the mathematical sum 255 + 1 is 256, but an 8-bit unsigned result cannot represent 256. Its low eight bits are `00000000`; the carry out is separate information. Always distinguish mathematical arithmetic from a particular machine or language operation.

## Byte order: endianness

When a multi-byte value is stored in memory, the system must define which byte occupies the lowest address.

For the 32-bit value `0x12345678`:

| Address order | Bytes at increasing addresses |
|---|---|
| Big-endian | `12 34 56 78` |
| Little-endian | `78 56 34 12` |

Endianness affects binary file formats, network protocol fields, device registers, and data exchanged between systems. It does not change the numerical value; it changes the order in which bytes are laid out.

## Character representation

Text is also data. ASCII assigns numeric codes to a limited character set. Unicode defines a much larger set of characters, while UTF-8 is a variable-length encoding that represents Unicode code points as one to four bytes.

Do not confuse a character, a Unicode code point, and a byte. A character such as `A` occupies one byte in UTF-8; many other characters require multiple bytes. This distinction matters when sizing buffers, parsing network messages, or indexing strings.

## Engineering connection

- Network protocols define field widths and byte order so independent hosts interpret messages consistently.
- Storage formats need explicit encoding and versioning to remain readable across implementations.
- C and C++ programmers must reason about object representation, alignment, padding, and aliasing rules.
- Go provides fixed-width integer types such as `uint8`, `int32`, and `uint64`, making width explicit in many interfaces.
- Drivers and low-level code must interpret device registers according to the hardware specification.

## Knowledge check

1. How many bit patterns exist in a 16-bit field?
2. What is the signed two's-complement range of an 8-bit integer?
3. Interpret `11111111` as both an unsigned and signed 8-bit value.
4. Show the eight-bit two's-complement representation of -18.
5. Explain how `0x12345678` appears in memory on little-endian and big-endian systems.
6. Why can a string's character count differ from its byte length?

## Practical investigation

Use Python to inspect fixed-width-looking bit patterns and byte order:

```bash
python3 - <<'PY'
value = 0x12345678
print("value:", hex(value))
print("big:  ", value.to_bytes(4, "big").hex(" "))
print("little:", value.to_bytes(4, "little").hex(" "))

pattern = 0b11111111
unsigned = pattern
signed = pattern - 256 if pattern & 0x80 else pattern
print("unsigned:", unsigned)
print("signed:  ", signed)
PY
```

Change the value and width. Observe that byte order changes layout, while the intended value remains the same.

## Further reading

- *Computer Systems: A Programmer's Perspective*, chapter 2.
- Unicode Consortium: [The Unicode Standard](https://www.unicode.org/standard/standard.html).
- Go specification: [Numeric types](https://go.dev/ref/spec#Numeric_types).

## Mastery evidence

- **Level 1:** Explain bits, width, signedness, endianness, and character encoding.
- **Level 2:** Produce and inspect representations using a program and a hex dump.
- **Level 3:** Diagnose a signedness, overflow, encoding, or byte-order bug from evidence.
- **Level 4:** Design a binary interface or file format with explicit width, byte order, and encoding rules.
